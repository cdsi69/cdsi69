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
function exporterGPX(collecte, pourZIP = false) {
//16 08 2026
    if (!collecte) {
        alert("Aucune collecte à exporter.");
        return;
    }

    let gpx = "";

    gpx += '<?xml version="1.0" encoding="UTF-8"?>\n';

    gpx += '<gpx version="1.1" ';
    gpx += 'creator="CDSI69" ';
    gpx += 'xmlns="http://www.topografix.com/GPX/1/1" ';
    gpx += 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ';
    gpx += 'xsi:schemaLocation="http://www.topografix.com/GPX/1/1 ';
    gpx += 'http://www.topografix.com/GPX/1/1/gpx.xsd">\n';

    gpx += '<trk>\n';

    gpx += '<name>' +
        collecte.nomCollecte +
        '</name>\n';

    // =============================================
    // Trace réellement parcourue : une nouvelle section GPX
    // après toute interruption supérieure à deux minutes.
    // =============================================

    const trace = collecte.traceParcourue || [];
    let segmentTraceOuvert = false;
    let dernierTempsTrace = null;

    for (let i = 0; i < trace.length; i++) {
        const point = trace[i];
        if (point.latitude == null || point.longitude == null) continue;
        const temps = point.timestamp == null ? null : Number(point.timestamp);
        if (segmentTraceOuvert && temps != null && dernierTempsTrace != null &&
            temps - dernierTempsTrace > 120000) {
            gpx += '</trkseg>\n';
            segmentTraceOuvert = false;
        }
        if (!segmentTraceOuvert) {
            gpx += '<trkseg>\n';
            segmentTraceOuvert = true;
        }
        gpx += '<trkpt lat="' + point.latitude + '" lon="' + point.longitude + '">';
        if (point.altitude != null) gpx += '<ele>' + point.altitude + '</ele>';
        if (temps != null && Number.isFinite(temps)) {
            gpx += '<time>' + new Date(temps).toISOString() + '</time>';
        }
        gpx += '</trkpt>\n';
        if (temps != null && Number.isFinite(temps)) dernierTempsTrace = temps;
    }
    if (segmentTraceOuvert) gpx += '</trkseg>\n';
    gpx += '</trk>\n';

    // =============================================
    // Trace complète des mesures GPS (sans filtre de distance)
    // =============================================

    const mesures = collecte.mesuresAltimetriques || [];
    if (mesures.length > 0) {
        gpx += '<trk>\n';
        gpx += '<name>Mesures GPS complètes - profil altimétrique</name>\n';
        let segmentMesuresOuvert = false;
        let dernierTempsMesures = null;
        for (let i = 0; i < mesures.length; i++) {
            const mesure = mesures[i];
            if (mesure.latitude == null || mesure.longitude == null) continue;
            if (!Number.isFinite(Number(mesure.latitude)) ||
                !Number.isFinite(Number(mesure.longitude))) continue;
            const temps = mesure.timestamp == null ? null : Number(mesure.timestamp);
            if (segmentMesuresOuvert && temps != null && dernierTempsMesures != null &&
                temps - dernierTempsMesures > 120000) {
                gpx += '</trkseg>\n';
                segmentMesuresOuvert = false;
            }
            if (!segmentMesuresOuvert) {
                gpx += '<trkseg>\n';
                segmentMesuresOuvert = true;
            }
            gpx += '<trkpt lat="' + Number(mesure.latitude) + '" lon="' + Number(mesure.longitude) + '">';
            if (mesure.altitude != null && Number.isFinite(Number(mesure.altitude))) {
                gpx += '<ele>' + Number(mesure.altitude) + '</ele>';
            }
            if (temps != null && Number.isFinite(temps)) {
                gpx += '<time>' + new Date(temps).toISOString() + '</time>';
                dernierTempsMesures = temps;
            }
            gpx += '</trkpt>\n';
        }
        if (segmentMesuresOuvert) gpx += '</trkseg>\n';
        gpx += '</trk>\n';
    }

    // =============================================
    // Waypoints CDSI69
    // =============================================

    const waypoints =
        collecte.waypoints || [];

    for (let i = 0; i < waypoints.length; i++) {

    const wp = waypoints[i];

    if (
        wp.latitude == null ||
        wp.longitude == null
    ) {
        continue;
    }

gpx += '<wpt ' +
    'lat="' + wp.latitude + '" ' +
    'lon="' + wp.longitude + '">\n';

gpx += '<name>WP' +
    String(wp.numero).padStart(3, "0") +
    '</name>\n';

// Protection des caractères spéciaux XML
function echapperXML(valeur) {

    return String(valeur ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");

}

gpx += '<desc>' +

    'Balisage : ' +
    echapperXML(wp.balisage) +

    '\n' +

    'Agglo : ' +
    echapperXML(wp.agglo) +

    '\n' +

    'Cheminement : ' +
    echapperXML(wp.cheminement) +

    '\n' +

    'Signalétique : ' +
    echapperXML(wp.signaletique) +
     '\n' +

    'Sécurité : ' +
    echapperXML(wp.securite) +

    '\n' +

    'Nuisances : ' +
    echapperXML(wp.nuisances) +

    '\n' +

    'Observation : ' +
    echapperXML(wp.obsNuisance) +

    '\n' +

    'Photos : ' +
    (wp.photos ? wp.photos.length : 0) +

    '\n' +

    'POI / POV : ' +
    echapperXML(wp.poiPov) +

    '\n' +

    'Pas à pas : ' +
    echapperXML(wp.pasAPas) +

    '\n' +

    'PK : ' +
    echapperXML(wp.pk) +

    '\n' +

    'Entre pas : ' +
    echapperXML(wp.entrePas) +

     '</desc>\n';


gpx += '</wpt>\n';

}


    gpx += '</gpx>\n';

    
    // =============================================
    // Création du fichier GPX
    // =============================================

const blob = new Blob(
    [gpx],
    {
        type: "application/gpx+xml"
    }
);

if (pourZIP) {

    return blob;

}

const url =
    URL.createObjectURL(blob);

const lien =
    document.createElement("a");

lien.href = url;

lien.download =
    collecte.nomCollecte +
    "_enrichi.gpx";

document.body.appendChild(lien);

lien.click();

document.body.removeChild(lien);

URL.revokeObjectURL(url);
}