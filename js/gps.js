/*    CDSI69
     Version : 2.18 -- décembre 2026
    Fichier : package.json

    Auteurs :
        Claude Frey
        &
        OpenAI ChatGPT

    
    Architecture :
        aide.html 
        index.html
        manifest.json
        package.json
        package-lock.json
        service-worker.js
        test-gps.html
        Version.txt
        vite.config.js
            |
            |__js
                +__app.js
                +__carte.js
                +__debug.js
                +__dictee.js
                +__export.js
                +__export_GPX.js
                +__gps.js
                +__gpx.js
                +__jszip.min.js
                +__leaflet.js
                +__leaflet-omnivore.js
                +__photos.js
                +__sauvegarde.js
                +__waypoints.js
                +__xlsx.bundle.js
                +__xlsx.full.min.js
            |__css
                +leaflet.css
                +__style.js
            |__dist
                |__assets
                |__images
                |__js
                +__index.html
            |__Documents
                +__CDSI69_Carnet_d_architecture_v1
            |__icones
                +__icon-50.png
                +__icon-125.png
                +__icon-192.png
                +__icon-512.png
            |__images
            |__node_modules
            |__public
                |__images
                |__js 
*/
'use strict';



// ----- Variables GPS -----

let latitudeGPS = null;
let longitudeGPS = null;
let horodatagePositionGPS = null;
let precisionPositionGPS = null;
let altitudeGPS = null;
let altitudePrecisionGPS = null;
let suiviGPS = null;
let marqueurGPS = null;
let traceMarcheur = null;
let traceParcourue = [];
// Mesures GPS validées, utilisées pour le profil altimétrique.
let mesuresAltimetriques = [];
let distanceTotale = 0;      // mètres réellement parcourus
let dernierPointGPS = null;  // dernier point retenu
let distanceCollecte = 0;
let dernierPointCollecte = null;



const DISTANCE_MINI = 3;      // seuil anti-jitter (mètres)

// Filtrage des positions enregistrées pendant une collecte pédestre.
const PRECISION_GPS_MAXI = 50;          // précision horizontale maximale (mètres)
const VITESSE_GPS_MAXI_KMH = 160;       // rejet des sauts manifestement aberrants
const DELAI_RUPTURE_TRACE = 120000;     // 2 minutes sans position fiable
let dernierePositionAccepteeCollecte = null;
let positionCandidateRepriseCollecte = null;
let interruptionsGPSCollecte = [];
let interruptionGPSCollecteActive = null;

// Surveillance du GPS pendant une collecte
const DELAI_SURVEILLANCE_GPS = 60000;       // 60 secondes
const DELAI_VERIFICATION_GPS = 15000;       // délai maximal d'une vérification ponctuelle
const DELAI_APRES_RELANCE_GPS = 60000;      // délai accordé après une relance
const INTERVALLE_CONTROLE_GPS = 5000;       // contrôle interne toutes les 5 secondes
const INTERVALLE_BIPS_GPS = 120000;         // rappel sonore toutes les 2 minutes

let dernierePositionWatchGPS = null;
let prochaineVerificationGPS = null;
let surveillanceGPSActive = false;
let verificationPonctuelleGPS = false;
let relanceGPSEnAttente = false;
let alerteGPSActive = false;
let dernierBipGPS = 0;
let contexteAudioGPS = null;
let elementAlerteGPS = null;


function mettreAJourPositionGPS(latitude, longitude) {
    

   if (marqueurGPS) {

    marqueurGPS.setLatLng([latitude, longitude]);

    if (!recentrageSuspendu) {

        carte.panTo([latitude, longitude]);

    }

    } 
    else {

        marqueurGPS = L.circleMarker(
            [latitude, longitude],
            {
                radius: 10,
                color: "white",
                weight: 3,
                fillColor: "red",
                fillOpacity: 1
            }
        ).addTo(carte);

  
    }
}


function mettreAJourTraceCollecte(latitude, longitude, altitude, altitudePrecision, horodatage, nouveauSegment) {

    // Ne rien enregistrer si aucune collecte n'est en cours
    if (collecteEnCoursPourEcran !== true) return;

    // Vérifier les coordonnées reçues
    latitude = Number(latitude);
    longitude = Number(longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        console.warn("CDSI69 : coordonnées GPS invalides.");
        return;
    }

    // Initialiser le tableau si nécessaire
    if (!Array.isArray(traceParcourue)) {
        traceParcourue = [];
    }

    // Calcul de la distance sans utiliser Leaflet
    function distanceGPSMetres(point1, point2) {

        const rayonTerre = 6371000;
        const radians = Math.PI / 180;

        const lat1 = point1.latitude * radians;
        const lat2 = point2.latitude * radians;

        const deltaLat = (point2.latitude - point1.latitude) * radians;
        const deltaLon = (point2.longitude - point1.longitude) * radians;

        const a =
            Math.sin(deltaLat / 2) ** 2 +
            Math.cos(lat1) *
            Math.cos(lat2) *
            Math.sin(deltaLon / 2) ** 2;

        return 2 * rayonTerre *
            Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    const pointActuel = {
        latitude: latitude,
        longitude: longitude,
        altitude: altitude,
        altitudePrecision: altitudePrecision,
        timestamp: Number.isFinite(Number(horodatage)) ? Number(horodatage) : Date.now(),
        nouveauSegment: nouveauSegment === true
    };

    // Premier point de la trace
    if (dernierPointCollecte === null) {

        dernierPointCollecte = pointActuel;

        traceParcourue.push(pointActuel);

        afficherDistanceCollecte();

    } else {

        // Après une interruption de plus de deux minutes, commencer
        // un nouveau segment sans compter la distance entre les deux zones.
        const tempsPrecedent = Number(dernierPointCollecte.timestamp);
        const tempsActuel = Number(pointActuel.timestamp);
        if (Number.isFinite(tempsPrecedent) && Number.isFinite(tempsActuel) &&
            tempsActuel - tempsPrecedent > DELAI_RUPTURE_TRACE) {
            dernierPointCollecte = pointActuel;
            traceParcourue.push(pointActuel);
            afficherDistanceCollecte();
        } else {
            // Distance depuis le dernier point retenu
            const distance = distanceGPSMetres(
                dernierPointCollecte,
                pointActuel
            );

            // Ignorer les petits déplacements dus aux imprécisions GPS
            if (distance < DISTANCE_MINI) return;

            // Ne jamais compter la liaison entre deux segments distincts.
            if (pointActuel.nouveauSegment !== true) {
                distanceCollecte += distance;
            }
            dernierPointCollecte = pointActuel;

            // Enregistrer le point dans la trace
            traceParcourue.push(pointActuel);
            afficherDistanceCollecte();
        }
    }

    // L'affichage de la trace est désormais facultatif.
    // Son absence ne bloque jamais l'enregistrement GPS.
    if (
        traceMarcheur &&
        typeof traceMarcheur.setLatLngs === "function"
    ) {

        const points = traceParcourue.map(function(p) {
            return [p.latitude, p.longitude];
        });

        try {

            traceMarcheur.setLatLngs(points);

        } catch (erreur) {

            console.warn(
                "CDSI69 : affichage de la trace momentanément indisponible.",
                erreur
            );

        }
    }
}


function mettreAJourDistanceCollecte(latitude, longitude) {

    const pointActuel = L.latLng(latitude, longitude);

    // Premier point
    if (dernierPointCollecte === null) {
        dernierPointCollecte = pointActuel;
        afficherDistanceCollecte();
        return;
    }

    const distance = dernierPointCollecte.distanceTo(pointActuel);

    // Ignore les petits déplacements dus aux imprécisions GPS
    if (distance >= DISTANCE_MINI) {

        distanceCollecte += distance;
        dernierPointCollecte = pointActuel;

        afficherDistanceCollecte();
    }
}

function afficherDistanceCollecte() {

    const zone = document.getElementById("tdbPK");

    if (!zone) return;

    if (distanceCollecte < 1000) {

        zone.textContent = Math.round(distanceCollecte) + " m";

    } else {

        zone.textContent = (distanceCollecte / 1000).toFixed(2) + " km";

    }

}

function preparerCollecte() {

       // Réinitialisation au démarrage de la collecte
    distanceCollecte = 0;
    dernierPointCollecte = null;
    traceParcourue = [];
    mesuresAltimetriques = [];
    dernierePositionAccepteeCollecte = null;
    positionCandidateRepriseCollecte = null;
    interruptionsGPSCollecte = [];
    interruptionGPSCollecteActive = null;
    afficherDistanceCollecte();

    if (groupeWaypoints) {
        
        groupeWaypoints.clearLayers();
   
    }

    // Supprimer l'ancienne trace rouge
    if (traceMarcheur) {
        carte.removeLayer(traceMarcheur);
        traceMarcheur = null;
    }

   // Création de la nouvelle trace rouge
    traceMarcheur = L.polyline([], {
        color: "red",
        weight: 4
    }).addTo(carte);

}


function distanceEntrePositionsGPS(a, b) {
    const r = 6371000;
    const rad = Math.PI / 180;
    const lat1 = Number(a.latitude) * rad;
    const lat2 = Number(b.latitude) * rad;
    const dLat = (Number(b.latitude) - Number(a.latitude)) * rad;
    const dLon = (Number(b.longitude) - Number(a.longitude)) * rad;
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * r * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function commencerInterruptionGPSCollecte(raison, mesure) {
    if (interruptionGPSCollecteActive) {
        // Une nouvelle mesure douteuse invalide la candidate de reprise précédente.
        positionCandidateRepriseCollecte = null;
        return;
    }

    interruptionGPSCollecteActive = {
        raison: raison,
        debut: Number(mesure && mesure.timestamp) || Date.now(),
        fin: null,
        positionAvant: dernierePositionAccepteeCollecte
            ? {
                latitude: dernierePositionAccepteeCollecte.latitude,
                longitude: dernierePositionAccepteeCollecte.longitude,
                timestamp: dernierePositionAccepteeCollecte.timestamp
            }
            : null,
        positionApres: null
    };

    positionCandidateRepriseCollecte = null;
}

function terminerInterruptionGPSCollecte(mesureReprise) {
    if (!interruptionGPSCollecteActive) return;

    interruptionGPSCollecteActive.fin = Number(mesureReprise.timestamp) || Date.now();
    interruptionGPSCollecteActive.positionApres = {
        latitude: mesureReprise.latitude,
        longitude: mesureReprise.longitude,
        timestamp: mesureReprise.timestamp
    };
    interruptionGPSCollecteActive.dureeMs = Math.max(
        0,
        interruptionGPSCollecteActive.fin - interruptionGPSCollecteActive.debut
    );

    interruptionsGPSCollecte.push(interruptionGPSCollecteActive);
    interruptionGPSCollecteActive = null;
}

function accepterMesureGPSCollecte(mesure, nouveauSegment) {
    const mesureConservee = {
        latitude: mesure.latitude,
        longitude: mesure.longitude,
        altitude: mesure.altitude,
        altitudePrecision: mesure.altitudePrecision,
        accuracy: mesure.accuracy,
        timestamp: mesure.timestamp
    };

    mesuresAltimetriques.push(mesureConservee);
    if (identifiantCollecte) {
        enregistrerMesureGPSDansBDD(identifiantCollecte, mesureConservee)
            .catch(function(erreur) {
                console.error("CDSI69 : échec de sauvegarde d'une mesure GPS dans IndexedDB.", erreur);
            });
    }

    mettreAJourTraceCollecte(
        mesure.latitude,
        mesure.longitude,
        mesure.altitude,
        mesure.altitudePrecision,
        mesure.timestamp,
        nouveauSegment === true
    );
    dernierePositionAccepteeCollecte = mesure;
}

function enregistrerPositionCollecteSiFiable(mesure) {
    const lat = Number(mesure.latitude);
    const lon = Number(mesure.longitude);
    const accuracy = Number(mesure.accuracy);
    const timestamp = Number(mesure.timestamp);

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(timestamp)) {
        commencerInterruptionGPSCollecte("position_invalide", mesure);
        return;
    }

    mesure.latitude = lat;
    mesure.longitude = lon;
    mesure.timestamp = timestamp;

    if (!Number.isFinite(accuracy) || accuracy > PRECISION_GPS_MAXI) {
        commencerInterruptionGPSCollecte("precision_insuffisante", mesure);
        return;
    }
    mesure.accuracy = accuracy;

    // Après rechargement/reprise, retrouver le dernier point fiable sauvegardé.
    if (!dernierePositionAccepteeCollecte && Array.isArray(traceParcourue) && traceParcourue.length) {
        const dernier = traceParcourue[traceParcourue.length - 1];
        if (Number.isFinite(Number(dernier.timestamp))) {
            dernierePositionAccepteeCollecte = {
                latitude: Number(dernier.latitude),
                longitude: Number(dernier.longitude),
                timestamp: Number(dernier.timestamp),
                accuracy: Number(dernier.accuracy)
            };
        }
    }

    if (!dernierePositionAccepteeCollecte) {
        accepterMesureGPSCollecte(mesure, false);
        return;
    }

    // Si une interruption est en cours, exiger deux positions fiables
    // successives et cohérentes avant de reprendre sur un nouveau segment.
    if (interruptionGPSCollecteActive || positionCandidateRepriseCollecte) {
        if (!positionCandidateRepriseCollecte) {
            positionCandidateRepriseCollecte = mesure;
            return;
        }

        const candidate = positionCandidateRepriseCollecte;
        const dtCandidate = (timestamp - Number(candidate.timestamp)) / 1000;
        if (dtCandidate <= 0 || dtCandidate > DELAI_RUPTURE_TRACE / 1000) {
            positionCandidateRepriseCollecte = mesure;
            return;
        }

        const vitesseCandidate = distanceEntrePositionsGPS(candidate, mesure) / dtCandidate * 3.6;
        if (!Number.isFinite(vitesseCandidate) || vitesseCandidate > VITESSE_GPS_MAXI_KMH) {
            positionCandidateRepriseCollecte = null;
            commencerInterruptionGPSCollecte("vitesse_aberrante", mesure);
            return;
        }

        terminerInterruptionGPSCollecte(candidate);
        positionCandidateRepriseCollecte = null;
        // Le premier point repris démarre un nouveau segment : aucune distance
        // n'est comptée entre la dernière position d'avant et la reprise.
        accepterMesureGPSCollecte(candidate, true);
        accepterMesureGPSCollecte(mesure, false);
        return;
    }

    const dt = (timestamp - Number(dernierePositionAccepteeCollecte.timestamp)) / 1000;
    if (dt <= 0) return;

    if (dt > DELAI_RUPTURE_TRACE / 1000) {
        commencerInterruptionGPSCollecte("absence_position", mesure);
        positionCandidateRepriseCollecte = mesure;
        return;
    }

    const vitesse = distanceEntrePositionsGPS(dernierePositionAccepteeCollecte, mesure) / dt * 3.6;
    if (!Number.isFinite(vitesse) || vitesse > VITESSE_GPS_MAXI_KMH) {
        commencerInterruptionGPSCollecte("vitesse_aberrante", mesure);
        return;
    }

    accepterMesureGPSCollecte(mesure, false);
}

function traiterPositionGPS(position) {

    latitudeGPS = position.coords.latitude;
    longitudeGPS = position.coords.longitude;

    horodatagePositionGPS = position.timestamp || Date.now();
    precisionPositionGPS = position.coords.accuracy;
    altitudeGPS = position.coords.altitude;
    altitudePrecisionGPS = position.coords.altitudeAccuracy;

    // Les positions ne sont enregistrées qu'après validation du filtre.
    if (collecteEnCoursPourEcran === true) {
        enregistrerPositionCollecteSiFiable({
            latitude: latitudeGPS,
            longitude: longitudeGPS,
            altitude: altitudeGPS,
            altitudePrecision: altitudePrecisionGPS,
            accuracy: precisionPositionGPS,
            timestamp: horodatagePositionGPS
        });
    }

    // Une position obtenue confirme que le GPS répond à nouveau.
    prochaineVerificationGPS = Date.now() + DELAI_SURVEILLANCE_GPS;
    relanceGPSEnAttente = false;
    masquerAlerteGPS();

    // Premier centrage de la carte hors connexion sur le GPS
    if (
        carteHorsLigne &&
        !carteHorsLigneCentreeGPS &&
        document.getElementById("cdsi_cartes").style.display !== "none"
    ) {
        carteHorsLigne.setView([latitudeGPS, longitudeGPS], 15);
        carteHorsLigneCentreeGPS = true;
    }

 const precision = Math.round(position.coords.accuracy);
const tdbAltitude = document.getElementById("tdbAltitude");

if (tdbAltitude) {
    const precisionVerticaleAffichee =
        altitudePrecisionGPS == null ||
        !Number.isFinite(Number(altitudePrecisionGPS))
            ? "indisponible (" + String(altitudePrecisionGPS) + ")"
            : "± " + Number(altitudePrecisionGPS).toFixed(1) + " m";

    const altitudeAffichee = altitudeGPS != null
        ? "⛰️ " + Math.round(altitudeGPS) + " m"
        : "⛰️ ---";

    //tdbAltitude.innerHTML =
    //    altitudeAffichee +
    //    "<br><small>Précision verticale reçue : " +
    //    precisionVerticaleAffichee +
    //    "</small>";
    tdbAltitude.textContent = altitudeAffichee;
}
    // ----- Etat du GPS -----
    const etatGPS = document.getElementById("etatGPS");
    if (etatGPS) {
        if (precision <= 15) {
            etatGPS.textContent = "🟢 GPS précision - de 15 m (" + precision + " m)";
        } else if (precision <= 50) {
            etatGPS.textContent = "🟡 GPS précision 15 à 50 m (" + precision + " m)";
        } else {
            etatGPS.textContent = "🔴 GPS précision + à 50 m (" + precision + " m)";
        }
    }

    const etatGPSCollecte = document.getElementById("etatGPSCollecte");
    if (etatGPSCollecte) {
        etatGPSCollecte.textContent = "🟢 GPS";
    }

    if (typeof verifierDemarrage === "function") {
        verifierDemarrage();
    }

    // ----- Ecart au GPX -----
    const tdbEcart = document.getElementById("tdbEcart");
    if (
        tdbEcart &&
        typeof pointsTrace !== "undefined" &&
        pointsTrace.length > 1
    ) {
        const resultat = segmentLePlusProcheGPX(
            L.latLng(latitudeGPS, longitudeGPS)
        );
        tdbEcart.textContent = Math.round(resultat.distance) + " m";
    } else if (tdbEcart) {
        tdbEcart.textContent = "--";
    }

    mettreAJourPositionGPS(latitudeGPS, longitudeGPS);
    // La trace de collecte est mise à jour exclusivement par
    // accepterMesureGPSCollecte(), après validation du filtre.
}

function activerAudioAlerteGPS() {

    const AudioContextDisponible =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextDisponible) {
        console.warn("CDSI69 : audio d'alerte non disponible sur ce navigateur.");
        return;
    }

    try {
        if (!contexteAudioGPS) {
            contexteAudioGPS = new AudioContextDisponible();
        }
        if (contexteAudioGPS.state === "suspended") {
            // Appel effectué à la suite d'une action de l'utilisateur.
            contexteAudioGPS.resume().catch(function(erreur) {
                console.warn("CDSI69 : activation audio impossible.", erreur);
            });
        }
    } catch (erreur) {
        console.warn("CDSI69 : initialisation audio impossible.", erreur);
    }
}

function emettreBipsAlerteGPS() {

    activerAudioAlerteGPS();
    if (!contexteAudioGPS || contexteAudioGPS.state !== "running") return;

    const maintenant = contexteAudioGPS.currentTime;

    [0, 0.32].forEach(function(decalage) {
        const oscillateur = contexteAudioGPS.createOscillator();
        const volume = contexteAudioGPS.createGain();
        oscillateur.type = "sine";
        oscillateur.frequency.value = 880;
        volume.gain.setValueAtTime(0.0001, maintenant + decalage);
        volume.gain.exponentialRampToValueAtTime(0.22, maintenant + decalage + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.0001, maintenant + decalage + 0.22);
        oscillateur.connect(volume);
        volume.connect(contexteAudioGPS.destination);
        oscillateur.start(maintenant + decalage);
        oscillateur.stop(maintenant + decalage + 0.24);
    });
}

function afficherAlerteGPS() {

    if (!elementAlerteGPS) {
        elementAlerteGPS = document.createElement("div");
        elementAlerteGPS.id = "alerteInterruptionGPS";
        elementAlerteGPS.setAttribute("role", "alert");
        elementAlerteGPS.style.cssText =
            "position:fixed;top:10px;left:4%;width:92%;box-sizing:border-box;" +
            "z-index:30000;background:#b42318;color:white;padding:14px 12px;" +
            "border:2px solid white;border-radius:8px;text-align:center;" +
            "font-size:17px;font-weight:bold;box-shadow:0 2px 10px #555;";
        document.body.appendChild(elementAlerteGPS);
    }

    elementAlerteGPS.textContent =
        "⚠️ ALERTE GPS : aucune position reçue. Vérifiez le téléphone et le signal GPS.";

    elementAlerteGPS.style.display = "block";
    alerteGPSActive = true;

    const maintenant = Date.now();
    if (maintenant - dernierBipGPS >= INTERVALLE_BIPS_GPS) {
        emettreBipsAlerteGPS();
        dernierBipGPS = maintenant;
    }

    const etatGPSCollecte = document.getElementById("etatGPSCollecte");
    if (etatGPSCollecte) {
        etatGPSCollecte.textContent = "🔴 GPS interrompu";
    }
}

function masquerAlerteGPS() {

    if (elementAlerteGPS) {
        elementAlerteGPS.style.display = "none";
    }

    alerteGPSActive = false;
    dernierBipGPS = 0;

    const etatGPSCollecte = document.getElementById("etatGPSCollecte");
    if (etatGPSCollecte) {
        etatGPSCollecte.textContent = "🟢 GPS";
    }
}

function relancerSuiviGPS() {

    if (suiviGPS !== null) {
        navigator.geolocation.clearWatch(suiviGPS);
        suiviGPS = null;
    }

    // Redémarre un seul watchPosition : jamais deux suivis simultanés.
    lancerSuiviGPS();
}

function lancerSuiviGPS() {

    if (!navigator.geolocation) {
        console.error("CDSI69 : géolocalisation indisponible.");
        return;
    }

    if (suiviGPS !== null) return;

    suiviGPS = navigator.geolocation.watchPosition(
        function(position) {
            dernierePositionWatchGPS = Date.now();
            traiterPositionGPS(position);
        },
        function(erreur) {
            console.warn("CDSI69 : erreur GPS watchPosition :", erreur.code, erreur.message);
        },
        {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 100000
        }
    );
}

function verifierReceptionGPS() {

    // Le suivi GPS reste démarré dès l'ouverture de l'application,
    // mais la surveillance et les alertes ne concernent que les collectes.
    if (typeof collecteEnCoursPourEcran === "undefined" || collecteEnCoursPourEcran !== true) {
        if (alerteGPSActive) masquerAlerteGPS();
        prochaineVerificationGPS = null;
        relanceGPSEnAttente = false;
        return;
    }

    if (verificationPonctuelleGPS || !navigator.geolocation) return;

    const maintenant = Date.now();

    if (prochaineVerificationGPS === null) {
        const derniereActivite = dernierePositionWatchGPS || maintenant;
        prochaineVerificationGPS = derniereActivite + DELAI_SURVEILLANCE_GPS;
    }

    if (maintenant < prochaineVerificationGPS) return;

    verificationPonctuelleGPS = true;

    // Important : on vérifie d'abord si le téléphone sait encore obtenir
    // une position. Cela évite de prendre une pause immobile pour une panne.
    navigator.geolocation.getCurrentPosition(
        function(position) {
            verificationPonctuelleGPS = false;
            traiterPositionGPS(position);

            // Si le watch n'a rien transmis depuis 60 s, on le renouvelle
            // discrètement. La position ponctuelle est aussi intégrée à la trace.
            if (
                dernierePositionWatchGPS === null ||
                Date.now() - dernierePositionWatchGPS >= DELAI_SURVEILLANCE_GPS
            ) {
                relancerSuiviGPS();
                dernierePositionWatchGPS = Date.now();
            }
        },
        function(erreur) {
            verificationPonctuelleGPS = false;
            console.warn("CDSI69 : vérification GPS ponctuelle en échec :", erreur.code);

            if (!relanceGPSEnAttente) {
                // Première vérification en échec : relance silencieuse.
                relanceGPSEnAttente = true;
                relancerSuiviGPS();
                prochaineVerificationGPS = Date.now() + DELAI_APRES_RELANCE_GPS;
                return;
            }

            // La relance n'a pas rétabli de position : on prévient le randonneur.
            afficherAlerteGPS();
            relancerSuiviGPS();
            prochaineVerificationGPS = Date.now() + DELAI_APRES_RELANCE_GPS;
        },
        {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: DELAI_VERIFICATION_GPS
        }
    );
}

function testerGPS() {

    // Évite un double démarrage du watchPosition.
    lancerSuiviGPS();

    if (!surveillanceGPSActive) {
        surveillanceGPSActive = true;
        setInterval(verifierReceptionGPS, INTERVALLE_CONTROLE_GPS);
    }
}

// Le premier geste de l'utilisateur pendant une collecte permet aussi
// de réactiver le contexte audio si Android l'a suspendu.
document.addEventListener("pointerdown", function() {
    if (typeof collecteEnCoursPourEcran !== "undefined" && collecteEnCoursPourEcran === true) {
        activerAudioAlerteGPS();
    }
}, { passive: true });

// Après une reprise de collecte, le clic sur « Reprendre » déverrouille
// également l'audio, même si la page vient d'être rechargée.
document.addEventListener("click", function() {
    if (typeof collecteEnCoursPourEcran !== "undefined" && collecteEnCoursPourEcran === true) {
        activerAudioAlerteGPS();
    }
});

async function mettreAJourBatterie() {

    let tdbBatterie =
        document.getElementById("tdbBatterie");

    if (!tdbBatterie) {
        return;
    }

    if (!navigator.getBattery) {

        tdbBatterie.textContent = "🔋 --";
        return;

    }

    let batterie =
        await navigator.getBattery();

    function afficherBatterie() {

        let niveau =
            Math.round(batterie.level * 100);

        let icone;

        if (niveau >= 50)
            icone = "🟢🔋";
        else if (niveau >= 30)
            icone = "🟡🔋";
        else if (niveau >= 15)
            icone = "🟠🔋";
        else
            icone = "🔴🔋";

        tdbBatterie.textContent =
            icone + " " + niveau + " %";

    }
  afficherBatterie();

    batterie.addEventListener(
        "levelchange",
        afficherBatterie
    );

}    

function getTraceParcourue() {
    return traceParcourue;
}
function getDistanceCollecte() {
    return distanceCollecte;
}

// Calcul altimétrique : moyenne glissante sur 5 mesures, puis seuil de
// confirmation de 10 m avec hystérésis pour éviter de compter le bruit GPS.
function calculerBilanAltimetrique(mesures) {
    const resultatVide = {
        denivelePositif: 0,
        deniveleNegatif: 0,
        altitudeMin: null,
        altitudeMax: null,
        nombreMesures: 0
    };

    if (!Array.isArray(mesures) || mesures.length === 0) return resultatVide;

    const valides = mesures.filter(function(m) {
        return m && m.altitude !== null && m.altitude !== undefined &&
            Number.isFinite(Number(m.altitude));
    });
    if (valides.length === 0) return resultatVide;

    const altitudes = valides.map(function(m) { return Number(m.altitude); });
    const lissees = altitudes.map(function(_alt, index) {
        const debut = Math.max(0, index - 2);
        const fin = Math.min(altitudes.length - 1, index + 2);
        let somme = 0;
        let nombre = 0;
        for (let j = debut; j <= fin; j++) {
            somme += altitudes[j];
            nombre++;
        }
        return somme / nombre;
    });

    const altitudeMin = Math.min.apply(null, lissees);
    const altitudeMax = Math.max.apply(null, lissees);
    const seuil = 10;
    let denivelePositif = 0;
    let deniveleNegatif = 0;
    let sens = 0; // 0 indéterminé, 1 montée, -1 descente
    let minimumInitial = lissees[0];
    let maximumInitial = lissees[0];
    let ancrage = lissees[0];
    let extreme = lissees[0];

    for (let i = 1; i < lissees.length; i++) {
        const altitude = lissees[i];

        if (sens === 0) {
            if (altitude < minimumInitial) minimumInitial = altitude;
            if (altitude > maximumInitial) maximumInitial = altitude;

            if (altitude - minimumInitial >= seuil) {
                sens = 1;
                ancrage = minimumInitial;
                extreme = altitude;
            } else if (maximumInitial - altitude >= seuil) {
                sens = -1;
                ancrage = maximumInitial;
                extreme = altitude;
            }
            continue;
        }

        if (sens === 1) {
            if (altitude > extreme) extreme = altitude;
            if (extreme - altitude >= seuil) {
                denivelePositif += extreme - ancrage;
                ancrage = extreme;
                extreme = altitude;
                sens = -1;
            }
        } else {
            if (altitude < extreme) extreme = altitude;
            if (altitude - extreme >= seuil) {
                deniveleNegatif += ancrage - extreme;
                ancrage = extreme;
                extreme = altitude;
                sens = 1;
            }
        }
    }

    // Comptabiliser la dernière pente même si aucun retournement de 10 m
    // n'est intervenu avant la fin de la collecte.
    if (sens === 1) denivelePositif += Math.max(0, extreme - ancrage);
    if (sens === -1) deniveleNegatif += Math.max(0, ancrage - extreme);

    return {
        denivelePositif: Math.round(denivelePositif),
        deniveleNegatif: Math.round(deniveleNegatif),
        altitudeMin: Math.round(altitudeMin),
        altitudeMax: Math.round(altitudeMax),
        nombreMesures: valides.length
    };
}

