/*
 * CDSI69 - Altimétrie IGN RGE ALTI
 * Calcul du D+ / D- à partir du profil IGN, avec filtre médian sur 10 m.
 * Ce module ne modifie jamais la trace GPS enregistrée.
 */
'use strict';

const API_ALTIMETRIE_IGN = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevationLine.json';
const FILTRE_MEDIAN_METRES = 10;
let altimetrieCollecte = null;

function distanceMetresIGN(a, b) {
    const R = 6371000;
    const rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat);
    const dLon = rad(b.lon - a.lon);
    const lat1 = rad(a.lat);
    const lat2 = rad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

// Recherche l'altitude IGN au point du profil le plus proche de chaque WP.
function calculerAltitudesWaypointsIGN(waypoints, profil, altitudesFiltrees) {
    if (!Array.isArray(waypoints) || !Array.isArray(profil) ||
        !Array.isArray(altitudesFiltrees)) {
        return [];
    }

    return waypoints
        .filter(wp => wp && wp.supprime !== true)
        .map(wp => {
            const latitude = Number(wp.latitude);
            const longitude = Number(wp.longitude);

            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
                return null;
            }

            const positionWP = { lat: latitude, lon: longitude };
            let meilleurIndex = -1;
            let meilleureDistance = Infinity;

            for (let i = 0; i < profil.length; i++) {
                const distance = distanceMetresIGN(positionWP, profil[i]);

                if (distance < meilleureDistance) {
                    meilleureDistance = distance;
                    meilleurIndex = i;
                }
            }

            // On écarte les WP trop éloignés de la trace.
            if (meilleurIndex === -1 || meilleureDistance > 30) {
                return {
                    numero: wp.numero,
                    altitude: null,
                    distanceProfilMetres: Number.isFinite(meilleureDistance)
                        ? Number(meilleureDistance.toFixed(2))
                        : null
                };
            }

            return {
                numero: wp.numero,
                altitude: Number(altitudesFiltrees[meilleurIndex].toFixed(2)),
                distanceProfilMetres: Number(meilleureDistance.toFixed(2))
            };
        })
        .filter(resultat => resultat !== null);
}

function medianeIGN(valeurs) {
    const triees = valeurs.slice().sort((a, b) => a - b);
    const milieu = Math.floor(triees.length / 2);
    return triees.length % 2
        ? triees[milieu]
        : (triees[milieu - 1] + triees[milieu]) / 2;
}

function filtrerProfilMedian10m(profil, distances) {
    const filtre = [];
    let gauche = 0;
    for (let i = 0; i < profil.length; i++) {
        while (gauche < i && distances[i] - distances[gauche] > FILTRE_MEDIAN_METRES / 2) {
            gauche++;
        }
        let droite = i;
        while (
            droite + 1 < profil.length &&
            distances[droite + 1] - distances[i] <= FILTRE_MEDIAN_METRES / 2
        ) {
            droite++;
        }
        filtre.push(medianeIGN(profil.slice(gauche, droite + 1).map(p => p.z)));
    }
    return filtre;
}

function calculerCumulsDenivele(altitudes) {
    let positif = 0;
    let negatif = 0;
    for (let i = 1; i < altitudes.length; i++) {
        const ecart = altitudes[i] - altitudes[i - 1];
        if (ecart > 0) positif += ecart;
        else negatif -= ecart;
    }
    return { positif, negatif };
}

function preparerTraceIGN(trace) {
    if (!Array.isArray(trace)) return [];
    const points = trace.map(p => ({
        lat: Number(p.latitude ?? p.lat),
        lon: Number(p.longitude ?? p.lon)
    })).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
        Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);

    // Éliminer les doublons consécutifs qui peuvent perturber le profil.
    return points.filter((p, i) => i === 0 ||
        p.lat !== points[i - 1].lat || p.lon !== points[i - 1].lon);
}

async function calculerAltimetrieIGN(trace, waypoints = []) {
    const points = preparerTraceIGN(trace);
    if (points.length < 2) {
        throw new Error('La trace GPS ne contient pas assez de positions valides pour calculer le dénivelé.');
    }

    let distanceTrace = 0;
    for (let i = 1; i < points.length; i++) {
        distanceTrace += distanceMetresIGN(points[i - 1], points[i]);
    }
    if (!(distanceTrace > 0)) throw new Error('La distance de la trace est nulle.');

    // Densité identique au test validé : environ une altitude IGN tous les 2,876 m.
    // Le nombre d'échantillons s'adapte à la longueur, avec une limite de 5 000.
    const sampling = Math.max(200, Math.min(5000, Math.round(distanceTrace / (11503.67 / 4000))));

    // L'API reçoit la géométrie complète. En cas de trace exceptionnellement longue,
    // on limite seulement le nombre de sommets transmis, en conservant début et fin.
    const MAX_SOMMETS = 5000;
    let ligne = points;
    if (points.length > MAX_SOMMETS) {
        ligne = [];
        const pas = (points.length - 1) / (MAX_SOMMETS - 1);
        for (let i = 0; i < MAX_SOMMETS; i++) {
            ligne.push(points[Math.round(i * pas)]);
        }
    }

    const payload = {
        lon: ligne.map(p => p.lon.toFixed(7)).join('|'),
        lat: ligne.map(p => p.lat.toFixed(7)).join('|'),
        resource: 'ign_rge_alti_wld',
        delimiter: '|',
        indent: 'false',
        measures: 'false',
        zonly: 'false',
        profile_mode: 'accurate',
        sampling: String(sampling)
    };

    const response = await fetch(API_ALTIMETRIE_IGN, {
        method: 'POST',
        headers: {
            'accept': 'application/json',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        throw new Error('Le service altimétrique IGN a répondu HTTP ' + response.status + '.');
    }

    const donnees = await response.json();
    if (!Array.isArray(donnees.elevations) || donnees.elevations.length < 2) {
        throw new Error('Le service IGN n’a pas renvoyé de profil altimétrique exploitable.');
    }

    const profil = donnees.elevations.map(p => ({
        lat: Number(p.lat),
        lon: Number(p.lon),
        z: Number(p.z)
    })).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
        Number.isFinite(p.z) && p.z > -1000);

    if (profil.length < 2) throw new Error('Le profil IGN ne contient pas assez d’altitudes valides.');

    const distances = [0];
    for (let i = 1; i < profil.length; i++) {
        distances.push(distances[i - 1] + distanceMetresIGN(profil[i - 1], profil[i]));
    }

    const altitudesFiltrees = filtrerProfilMedian10m(profil, distances);
   const cumuls = calculerCumulsDenivele(altitudesFiltrees);
const altitudesTriees = altitudesFiltrees.slice().sort((a, b) => a - b);
const altitudesWaypoints = calculerAltitudesWaypointsIGN(
    waypoints, profil, altitudesFiltrees
);

    return {
        source: 'IGN RGE ALTI',
        statut: 'calcule',
        dateCalcul: new Date().toISOString(),
        filtreMedianMetres: FILTRE_MEDIAN_METRES,
        distanceTraceMetres: Number(distanceTrace.toFixed(2)),
        distanceProfilMetres: Number(distances[distances.length - 1].toFixed(2)),
        nombrePositionsGPS: points.length,
        nombreAltitudesIGN: profil.length,
        altitudesWaypoints: altitudesWaypoints,
        echantillonnageDemande: sampling,
        denivelePositif: Number(cumuls.positif.toFixed(2)),
        deniveleNegatif: Number(cumuls.negatif.toFixed(2)),
        altitudeMin: Number(altitudesTriees[0].toFixed(2)),
        altitudeMax: Number(altitudesTriees[altitudesTriees.length - 1].toFixed(2))
    };
}

function creerAltimetrieEnAttente() {
    return {
        source: 'IGN RGE ALTI',
        statut: 'en_attente',
        dateCalcul: null,
        filtreMedianMetres: FILTRE_MEDIAN_METRES,
        denivelePositif: null,
        deniveleNegatif: null,
        altitudeMin: null,
        altitudeMax: null
    };
}
