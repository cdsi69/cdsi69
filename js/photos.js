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
// =====================================================
// CDSI69 - GESTION DES PHOTOS
// Stockage local IndexedDB
// =====================================================

const NOM_BDD_PHOTOS = "CDSI69_Photos";
const VERSION_BDD_PHOTOS = 2;

const NOM_MAGASIN_PHOTOS = "photos";
const NOM_MAGASIN_GPS = "mesuresGPS";

let bddPhotos = null;


// =====================================================
// OUVERTURE DE LA BASE DE DONNÉES
// =====================================================

function ouvrirBasePhotos() {

    return new Promise(function(resolve, reject) {

        const requete = indexedDB.open(
            NOM_BDD_PHOTOS,
            VERSION_BDD_PHOTOS
        );

        requete.onupgradeneeded = function(event) {

            const bdd = event.target.result;

            // Magasin existant des photos : on le conserve.
            if (!bdd.objectStoreNames.contains(NOM_MAGASIN_PHOTOS)) {

                bdd.createObjectStore(
                    NOM_MAGASIN_PHOTOS,
                    { keyPath: "id" }
                );

            }

            // Nouveau magasin pour les mesures GPS.
            if (!bdd.objectStoreNames.contains(NOM_MAGASIN_GPS)) {

                const magasinGPS = bdd.createObjectStore(
                    NOM_MAGASIN_GPS,
                    {
                        keyPath: "id",
                        autoIncrement: true
                    }
                );

                // Index permettant de retrouver les mesures
                // appartenant à une collecte précise.
                magasinGPS.createIndex(
                    "collecteId",
                    "collecteId",
                    { unique: false }
                );

            }

        };

        requete.onsuccess = function(event) {

            bddPhotos = event.target.result;

            // Fermer proprement cette connexion si une
            // évolution ultérieure de la base est demandée.
            bddPhotos.onversionchange = function() {
                bddPhotos.close();
            };

            resolve(bddPhotos);

        };

        requete.onerror = function() {

            reject(requete.error);

        };

    });

}
// =====================================================
// ENREGISTRER UNE PHOTO DANS INDEXEDDB
// =====================================================

function enregistrerPhotoDansBDD(photo) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

     const transaction =
                bdd.transaction(
                    [NOM_MAGASIN_PHOTOS],
                    "readwrite"
                );

            const magasin =
                transaction.objectStore(
                    NOM_MAGASIN_PHOTOS
                );


            const requete =
                magasin.put(photo);

          requete.onsuccess = function() {

    

    resolve();

};

            requete.onerror = function() {

                reject(requete.error);

            };

        });

    });

}


// =====================================================
// RÉCUPÉRER UNE PHOTO DEPUIS INDEXEDDB
// ===================================================== 
 function recupererPhotoDepuisBDD(id) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

            const transaction =
                bdd.transaction(
                    [NOM_MAGASIN_PHOTOS],
                    "readonly"
                );

            const magasin =
                transaction.objectStore(
                    NOM_MAGASIN_PHOTOS
                );



            const requete =
                magasin.get(id);

            requete.onsuccess = function() {

                resolve(requete.result);

            };

            requete.onerror = function() {

                reject(requete.error);

            };

        });

    });

}  

// SUPPRIMER UNE PHOTO DEPUIS INDEXEDDB
// =====================================================

function supprimerPhotoDepuisBDD(id) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

            const transaction =
                bdd.transaction(
                    [NOM_MAGASIN_PHOTOS],
                    "readwrite"
                );

            const magasin =
                transaction.objectStore(
                    NOM_MAGASIN_PHOTOS
                );

            const requete =
                magasin.delete(id);

            requete.onsuccess = function() {

                resolve();

            };

            requete.onerror = function() {

                reject(requete.error);

            };

        });

    });
} 

// =====================================================
// CDSI69 - STOCKAGE DES MESURES GPS
// =====================================================

// Enregistrer immédiatement une mesure GPS.
function enregistrerMesureGPSDansBDD(collecteId, mesure) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

            const transaction = bdd.transaction(
                [NOM_MAGASIN_GPS],
                "readwrite"
            );

            const magasin = transaction.objectStore(
                NOM_MAGASIN_GPS
            );

            magasin.add({
                collecteId: collecteId,
                mesure: { ...mesure },
                dateEnregistrement: Date.now()
            });

            transaction.oncomplete = function() {
                resolve();
            };

            transaction.onerror = function() {
                reject(transaction.error);
            };

            transaction.onabort = function() {
                reject(transaction.error);
            };

        });

    });

}


// =====================================================
// RÉCUPÉRER LES MESURES GPS D'UNE COLLECTE
// =====================================================

function recupererMesuresGPSDepuisBDD(collecteId) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

            const transaction = bdd.transaction(
                [NOM_MAGASIN_GPS],
                "readonly"
            );

            const magasin = transaction.objectStore(
                NOM_MAGASIN_GPS
            );

            const index = magasin.index("collecteId");

            const requete = index.getAll(
                IDBKeyRange.only(collecteId)
            );

            requete.onsuccess = function() {

                const mesures = requete.result.map(function(element) {
                    return element.mesure;
                });

                resolve(mesures);

            };

            requete.onerror = function() {
                reject(requete.error);
            };

        });

    });

}


// =====================================================
// SUPPRIMER LES MESURES GPS D'UNE COLLECTE
// =====================================================

function supprimerMesuresGPSDepuisBDD(collecteId) {

    return ouvrirBasePhotos().then(function(bdd) {

        return new Promise(function(resolve, reject) {

            const transaction = bdd.transaction(
                [NOM_MAGASIN_GPS],
                "readwrite"
            );

            const magasin = transaction.objectStore(
                NOM_MAGASIN_GPS
            );

            const index = magasin.index("collecteId");

            const requete = index.openCursor(
                IDBKeyRange.only(collecteId)
            );

            requete.onsuccess = function(event) {

                const curseur = event.target.result;

                if (curseur) {
                    curseur.delete();
                    curseur.continue();
                }

            };

            transaction.oncomplete = function() {
                resolve();
            };

            transaction.onerror = function() {
                reject(transaction.error);
            };

            transaction.onabort = function() {
                reject(transaction.error);
            };

        });

    });

}
