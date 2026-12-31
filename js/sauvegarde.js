/*ChatGPT
    CDSI69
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
// ======================================================
// Sauvegarde automatique de la collecte
// ======================================================

let collecteModifiee = false;

// ======================================================
// Sauvegarde automatique toutes les 30 secondes
// ======================================================

let intervalleSauvegardeAutomatique = null;

// Informations nécessaires au recalcul IGN d'une collecte archivée
let zipArchiveCollecteEnCours = null;
let nomFichierCDSI69DansZip = null;
let nomArchiveCollecteEnCours = null;

function effectuerSauvegardeAutomatique() {

    if (collecteEnCoursPourEcran !== true) {
        return;
    }

    try {

        sauvegarderCollecte();

    } catch (erreur) {

        console.error(
            "CDSI69 : échec de la sauvegarde automatique.",
            erreur
        );

    }

}

function demarrerSauvegardeAutomatique() {

    // Éviter de créer plusieurs minuteries
    arreterSauvegardeAutomatique();

    // Première sauvegarde immédiate
    effectuerSauvegardeAutomatique();

    // Puis sauvegarde toutes les 30 secondes
    intervalleSauvegardeAutomatique = setInterval(
        effectuerSauvegardeAutomatique,
        30000
    );

}

function arreterSauvegardeAutomatique() {

    if (intervalleSauvegardeAutomatique !== null) {

        clearInterval(
            intervalleSauvegardeAutomatique
        );

        intervalleSauvegardeAutomatique = null;

    }

}

// Sauvegarde supplémentaire si l'application passe en arrière-plan
document.addEventListener("visibilitychange", function() {

    if (
        document.visibilityState === "hidden" &&
        collecteEnCoursPourEcran === true
    ) {

        effectuerSauvegardeAutomatique();

    }

});

function sauvegarderCollecte() {

   const collecte = {

    version: "V2.18",

    dateSauvegarde: Date.now(),
    
    identifiantCollecte,

    //nomCollecte,
    nomCollecte: document.getElementById("tdbCircuit").textContent,

    informationsCollecte: { ...informationsCollecte },

    numeroWP,

    distanceCollecte,

    traceParcourue,

    // Mesures GPS validées et historique des interruptions éventuelles.
    mesuresAltimetriques: mesuresAltimetriques || [],
    interruptionsGPSCollecte: Array.isArray(interruptionsGPSCollecte)
        ? interruptionsGPSCollecte
        : [],
    interruptionGPSCollecteActive: interruptionGPSCollecteActive || null,
    positionCandidateRepriseCollecte: positionCandidateRepriseCollecte || null,
    dernierePositionAccepteeCollecte: dernierePositionAccepteeCollecte || null,

    contenuGPX,

    waypoints: waypoints.map(wp => {

        const copie = { ...wp };

        delete copie.marqueur;

        return copie;

    })

};

    localStorage.setItem(
        "CDSI69_Collecte",
        JSON.stringify(collecte)
    );

   

    collecteModifiee = false;

  
}

function supprimerCollecteInterrompue() {

    const confirmation = confirm(
        "Voulez-vous vraiment supprimer cette collecte interrompue ?\n\n" +
        "La trace GPS, les waypoints et toutes les informations enregistrées seront définitivement supprimés."
    );

    if (!confirmation) {
        return;
    }

    // Suppression de la collecte sauvegardée
    localStorage.removeItem("CDSI69_Collecte");

    // Mise à jour de la variable si elle existe
    if (typeof collecteInterrompue !== "undefined") {
        collecteInterrompue = null;
    }

    // Fermeture de la fenêtre
    fermerCollecteInterrompue();

    alert("La collecte interrompue a été supprimée.");
}


async function nettoyerCollecteInterrompue() {

    // Supprimer les mesures GPS de cette collecte dans IndexedDB
    if (identifiantCollecte) {

        try {

            await supprimerMesuresGPSDepuisBDD(identifiantCollecte);

            console.log(
                "CDSI69 : mesures GPS supprimées d'IndexedDB."
            );

        } catch (erreur) {

            console.error(
                "CDSI69 : erreur lors du nettoyage des mesures GPS.",
                erreur
            );

        }

    }

    // Supprimer la sauvegarde locale
    localStorage.removeItem("CDSI69_Collecte");

    if (typeof collecteInterrompue !== "undefined") {
        collecteInterrompue = null;
    }

}


function collecteModifieeDepuisDerniereSauvegarde() {

    collecteModifiee = true;

}


function restaurerCollecte(collecte) {

    if (!collecte) {
      
        return;
    }


    nomCollecte = collecte.nomCollecte;

        identifiantCollecte =
        collecte.identifiantCollecte || creerIdentifiantCollecte();

    if (
    collecte.informationsCollecte &&
    typeof collecte.informationsCollecte === "object"
) {
    Object.assign(
        informationsCollecte,
        collecte.informationsCollecte
    );

    const champVitesse = document.getElementById("vitesseMoyenne");

    if (
        champVitesse &&
        Number.isFinite(Number(informationsCollecte.vitesse)) &&
        Number(informationsCollecte.vitesse) > 0
    ) {
        champVitesse.value = Number(informationsCollecte.vitesse);
    }
}

    // ===== Restauration des variables =====


    if (collecte.numeroWP !== undefined) {
        numeroWP = collecte.numeroWP;
    } else {
        const anciensWaypoints = Array.isArray(collecte.waypoints)
            ? collecte.waypoints
            : [];

        numeroWP = anciensWaypoints.length + 1;
    }


   
distanceCollecte = Number(collecte.distanceCollecte) || 0;

traceParcourue = Array.isArray(collecte.traceParcourue)
    ? collecte.traceParcourue
    : [];

mesuresAltimetriques = Array.isArray(collecte.mesuresAltimetriques)
    ? collecte.mesuresAltimetriques
    : [];
interruptionsGPSCollecte = Array.isArray(collecte.interruptionsGPSCollecte)
    ? collecte.interruptionsGPSCollecte
    : [];
interruptionGPSCollecteActive = collecte.interruptionGPSCollecteActive || null;
positionCandidateRepriseCollecte = collecte.positionCandidateRepriseCollecte || null;
dernierePositionAccepteeCollecte = collecte.dernierePositionAccepteeCollecte || null;
    altimetrieCollecte = collecte.altimetrie || null;

// Restaurer le dernier point retenu pour poursuivre
// correctement le calcul de distance.
dernierPointCollecte = traceParcourue.length > 0
    ? traceParcourue[traceParcourue.length - 1]
    : null;


    contenuGPX = collecte.contenuGPX;

    if (contenuGPX) {

    chargerTexteGPX(contenuGPX);

}


    // ===== Restauration des waypoints =====

    waypoints = Array.isArray(collecte.waypoints)
        ? collecte.waypoints
        : [];

    groupeWaypoints.clearLayers();

    waypoints.forEach(function (wp) {
        restaurerWaypoint(wp);
    });

    // ===== Mise à jour du tableau de bord =====

    document.getElementById("tdbCircuit").textContent =
        nomCollecte || "-";

    document.getElementById("nbWaypoints").textContent =
        waypoints.length;

    document.getElementById("tdbPK").textContent =
        Math.round(distanceCollecte) + " m";



    let points = traceParcourue.map(p => [
    p.latitude,
    p.longitude
]);

if (traceMarcheur) {
    traceMarcheur.setLatLngs(points);

    // Facultatif mais pratique : centrer la carte sur la trace
   
   if (points.length > 1) {

    setTimeout(function () {

        carte.invalidateSize();

        carte.fitBounds(traceMarcheur.getBounds(), {
            padding: [20, 20],
            maxZoom: 17
        });

    }, 100);

}


}

//debugTel(
//    "Restauration",
//    "Trace : " + traceParcourue.length +
//    "\nWaypoints restaurés : " + waypoints.length
//);

}


// =============================================
// Récupération des mesures GPS depuis IndexedDB
// =============================================

async function restaurerMesuresGPSDepuisBDD() {

    if (!identifiantCollecte) {
        return;
    }

    try {

        const mesuresBDD =
            await recupererMesuresGPSDepuisBDD(identifiantCollecte);

        if (!Array.isArray(mesuresBDD) || mesuresBDD.length === 0) {
            return;
        }

        // Fusionner les mesures locales et celles d'IndexedDB
        const mesuresFusionnees = new Map();

        const toutesLesMesures = [
            ...(mesuresAltimetriques || []),
            ...mesuresBDD
        ];

        toutesLesMesures.forEach(function(mesure) {

            const cle =
                mesure.timestamp + "|" +
                mesure.latitude + "|" +
                mesure.longitude;

            mesuresFusionnees.set(cle, mesure);

        });

        // Remettre les mesures dans l'ordre chronologique
        mesuresAltimetriques = Array.from(
            mesuresFusionnees.values()
        ).sort(function(a, b) {

            return a.timestamp - b.timestamp;

        });

        console.log(
            "CDSI69 : mesures GPS restaurées depuis IndexedDB :",
            mesuresAltimetriques.length
        );

    } catch (erreur) {

        console.error(
            "CDSI69 : erreur lors de la récupération des mesures GPS.",
            erreur
        );

    }

}


function verifierCollecteInterrompue() {

    let texte = localStorage.getItem("CDSI69_Collecte");

    if (!texte) {

        

        return null;

    }

   

    return JSON.parse(texte);

}

function afficherCollecteInterrompue(collecte) {

    const date = new Date(collecte.dateSauvegarde);

    document.getElementById("resumeCollecte").innerHTML =
        "<p><b>Nom de la collecte :</b><br>" +
        (collecte.nomCollecte || "Collecte sans nom") +
        "</p>" +

        "<p><b>Dernière sauvegarde :</b><br>" +
        date.toLocaleString("fr-FR") +
        "</p>" +

        "<p><b>Dernier WP enregistré :</b><br>WP " +
        collecte.waypoints.length +
        "</p>";

    document.getElementById("fenetreCollecte")
        .classList.remove("cache");
}

function fermerCollecteInterrompue() {

    document
        .getElementById("fenetreCollecte")
        .classList.add("cache");

}

 
async function preparerRepriseCollecte(collecte) {

    if (!collecte || typeof collecte !== "object") {
        alert("Aucune collecte à reprendre.");
        return;
    }

    // Afficher l'écran de collecte
    document.getElementById("cdsi_preparation").style.display = "none";
    document.getElementById("cdsi_collecte").style.display = "block";

    // Initialiser la carte
    initialiserCarte();

    setTimeout(() => {
        if (carte) {
            carte.invalidateSize();
        }
    }, 100);

    
    // Vérifier que la trace rouge est bien présente sur la carte
    if (
        !traceMarcheur ||
        !carte.hasLayer(traceMarcheur)
    ) {
        traceMarcheur = L.polyline([], {
            color: "red",
            weight: 4
        }).addTo(carte);

        console.log("Trace rouge recréée pour la reprise");
    }


    // Restaurer toutes les données de la collecte
restaurerCollecte(collecte);

// Récupérer les mesures GPS complémentaires depuis IndexedDB
await restaurerMesuresGPSDepuisBDD();

collecteReprise = true;

collecteActive = collecte;
collecteEnCoursPourEcran = true;

    // Réactiver les fonctions de suivi
    activerVerrouEcran();
    demarrerSauvegardeAutomatique();
    testerGPS();
}


function reprendreCollecte() {

    // Fermer la fenêtre de collecte interrompue
    fermerCollecteInterrompue();

    let collecte = collecteActive;

    // Si aucune collecte n'est disponible en mémoire,
    // rechercher la sauvegarde automatique.
    if (!collecte || typeof collecte !== "object") {

        let texte = localStorage.getItem("CDSI69_Collecte");

        if (!texte) {
            alert("Aucune collecte sauvegardée.");
            return;
        }

        try {
            collecte = JSON.parse(texte);
        } catch (erreur) {
            alert("La sauvegarde de la collecte est illisible.");
            console.error(erreur);
            return;
        }
    }

    preparerRepriseCollecte(collecte);
}


function reprendreCollecteDepuisFichier() {

    preparerRepriseCollecte(collecteActive);
}
  

function ouvrirCollecte() {

    document.getElementById("fichierCollecte").click();

}

//--------------------------------------------------


async function chargerCollecte(event) {

    const fichier = event.target.files[0];

    if (!fichier) return;

    // =============================================
    // Cas d'un fichier ZIP
    // =============================================

    if (fichier.name.toLowerCase().endsWith(".zip")) {

        try {

            const zip = await JSZip.loadAsync(fichier);

            let nomCDSI69 = null;

            Object.keys(zip.files).forEach(function(nom) {

                if (
                    nom.toLowerCase().endsWith(".cdsi69") &&
                    !zip.files[nom].dir
                ) {
                    nomCDSI69 = nom;
                }

            });

            if (!nomCDSI69) {

                alert(
                    "❌ Aucun fichier .cdsi69 trouvé dans ce ZIP."
                );
                return;
            }

            const contenu =
                await zip.files[nomCDSI69].async("text");

            const collecte = JSON.parse(contenu);

            collecteActive = collecte;

            // Mémorisation de l'archive pour sa mise à jour
            zipArchiveCollecteEnCours = zip;
            nomFichierCDSI69DansZip = nomCDSI69;
            nomArchiveCollecteEnCours = fichier.name;

            // Calcul IGN en attente ?
            if (
                collecte.altimetrie &&
                collecte.altimetrie.statut === "en_attente"
            ) {
                afficherCalculAltimetrieArchivee(collecte);
            } else {
                afficherRepriseCollecteArchivee(collecte);
            }

        } catch (erreur) {

            alert(
                "❌ Impossible d'ouvrir la collecte :\n\n" +
                erreur.message
            );

        }

        return;
    }

    // =============================================
    // Cas d'un fichier .cdsi69
    // =============================================

    const lecteur = new FileReader();

    lecteur.onload = function(e) {

        try {

            const collecte = JSON.parse(e.target.result);

            collecteActive = collecte;

            // Aucun ZIP associé
            zipArchiveCollecteEnCours = null;
            nomFichierCDSI69DansZip = null;
            nomArchiveCollecteEnCours = null;

            // Calcul IGN en attente ?
            if (
                collecte.altimetrie &&
                collecte.altimetrie.statut === "en_attente"
            ) {
                afficherCalculAltimetrieArchivee(collecte);
            } else {
                afficherCollecteInterrompue(collecte);
            }

        } catch (erreur) {

            alert(
                "❌ Impossible de lire la collecte :\n\n" +
                erreur.message
            );

        }

    };

    lecteur.readAsText(fichier);
}


function afficherRepriseCollecteArchivee(collecte) {

    const date =
        collecte.dateSauvegarde
            ? new Date(collecte.dateSauvegarde)
            : null;

    document.getElementById("resumeRepriseArchivee").innerHTML =

        "<p><b>Nom de la collecte :</b><br>" +
        (collecte.nomCollecte || "Collecte sans nom") +
        "</p>" +

        "<p><b>Date de la collecte :</b><br>" +
        (date
            ? date.toLocaleString("fr-FR")
            : "Date inconnue") +
        "</p>" +

        "<p><b>Dernier WP enregistré :</b><br>WP " +
        (collecte.waypoints
            ? collecte.waypoints.length
            : 0) +
        "</p>";

    document.getElementById("fenetreRepriseArchivee")
        .classList.remove("cache");
}


function reprendreCollecteArchivee() {

    // Si le dénivelé IGN est en attente,
    // lancer le calcul au lieu de reprendre le GPS.

    if (
        collecteActive &&
        collecteActive.altimetrie &&
        collecteActive.altimetrie.statut === "en_attente"
    ) {

        calculerDeniveleArchivee();
        return;

    }

    // Sinon, fonctionnement habituel : reprise de la collecte.

    document.getElementById("fenetreRepriseArchivee")
        .classList.add("cache");

    reprendreCollecteDepuisFichier();

}



function annulerRepriseArchivee() {

    document.getElementById("fenetreRepriseArchivee")
        .classList.add("cache");

    collecteActive = null;

}

function telechargerBlobCollecte(blob, nom) {

    const url = URL.createObjectURL(blob);

    const lien = document.createElement("a");

    lien.href = url;
    lien.download = nom;

    document.body.appendChild(lien);

    lien.click();

    document.body.removeChild(lien);

    setTimeout(() => URL.revokeObjectURL(url), 1500);

}


function afficherCalculAltimetrieArchivee(collecte) {

    document.getElementById("titreRepriseArchivee").textContent =
        "Dénivelé en attente";

    document.getElementById("resumeRepriseArchivee").innerHTML =
        "<p><b>Collecte :</b><br>" +
        (collecte.nomCollecte || "Collecte sans nom") +
        "</p>" +
        "<p>Cette collecte est déjà enregistrée. Seul le calcul du dénivelé IGN reste à effectuer.</p>" +
        "<p>Le calcul ne relancera pas le GPS et ne modifiera pas la trace enregistrée.</p>";

    const bouton = document.getElementById("btnReprendreArchivee");

    bouton.textContent = "⛰️ Calculer D+ et D−";

    document.getElementById("fenetreRepriseArchivee").classList.remove("cache");

}


async function calculerDeniveleArchivee() {

    const collecte = collecteActive;

    if (!collecte) return;

    const bouton = document.getElementById("btnReprendreArchivee");

    bouton.disabled = true;
    bouton.textContent = "Calcul IGN en cours…";

    try {

        // Calcul du dénivelé à partir de la trace enregistrée
       collecte.altimetrie = await calculerAltimetrieIGN(
    collecte.traceParcourue || [],
    collecte.waypoints || []
);

        collecte.version = "2.18";
        collecte.dateCalculAltimetrique = collecte.altimetrie.dateCalcul;

        altimetrieCollecte = collecte.altimetrie;

        // Préparation des photos des waypoints
        (collecte.waypoints || []).forEach(wp => {
            if (!Array.isArray(wp.photos)) {
                wp.photos = [];
            }
        });

        // Création des deux fichiers actualisés
        const fichierCDSI69 = telechargerCollecte(collecte, true);
        const fichierExcel = exporterExcel(collecte, true);

        if (zipArchiveCollecteEnCours) {

            // Remplacement du fichier .cdsi69 dans le ZIP
            zipArchiveCollecteEnCours.file(
                nomFichierCDSI69DansZip,
                fichierCDSI69
            );

            // Recherche du fichier Excel déjà présent
            const nomExcelExistant = Object.keys(
                zipArchiveCollecteEnCours.files
            ).find(nom =>
                !zipArchiveCollecteEnCours.files[nom].dir &&
                nom.toLowerCase().endsWith(".xlsx")
            );

            const nomExcel = nomExcelExistant ||
                ((collecte.nomCollecte || "Collecte") + ".xlsx");

            // Remplacement du fichier Excel
            zipArchiveCollecteEnCours.file(
                nomExcel,
                fichierExcel
            );

            // Reconstruction du ZIP en conservant les autres fichiers
            const blob = await zipArchiveCollecteEnCours.generateAsync({
                type: "blob"
            });

            telechargerBlobCollecte(
                blob,
                nomArchiveCollecteEnCours ||
                ((collecte.nomCollecte || "Collecte") + ".zip")
            );

        } else {

            // Cas d'un fichier .cdsi69 ouvert seul
            telechargerBlobCollecte(
                fichierCDSI69,
                (collecte.nomCollecte || "Collecte") + ".cdsi69"
            );

            telechargerBlobCollecte(
                fichierExcel,
                (collecte.nomCollecte || "Collecte") + ".xlsx"
            );

        }

        document.getElementById("fenetreRepriseArchivee")
            .classList.add("cache");

        alert(
            "✅ Calcul altimétrique terminé.\n\n" +
            "D+ : " +
            collecte.altimetrie.denivelePositif.toFixed(2) + " m\n" +
            "D− : " +
            collecte.altimetrie.deniveleNegatif.toFixed(2) + " m\n\n" +
            (zipArchiveCollecteEnCours
                ? "Une nouvelle archive ZIP a été créée avec les fichiers CDSI69 et Excel mis à jour. Les autres fichiers de l’archive ont été conservés."
                : "Les fichiers CDSI69 et Excel mis à jour ont été téléchargés.")
        );

        // Libération des références à l'archive
        zipArchiveCollecteEnCours = null;
        nomFichierCDSI69DansZip = null;
        nomArchiveCollecteEnCours = null;
        collecteActive = null;

    } catch (erreur) {

        alert(
            "⚠️ Le calcul IGN n’a pas abouti.\n\n" +
            erreur.message +
            "\n\nLa collecte d’origine n’a pas été modifiée. Vous pourrez réessayer ultérieurement."
        );

    } finally {

        bouton.disabled = false;
        bouton.textContent = "⛰️ Calculer D+ et D−";

    }

}
