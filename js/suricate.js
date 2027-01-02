/*
 * CDSI69 - Module Suricate
 * Formulaire local et consultation des signalements enregistrés.
 * MODE TEST : aucune transmission réseau n'est effectuée.
 */
(function () {
    "use strict";

    const CLE_STOCKAGE = "CDSI69_SignalementsSuricate";
    const boutonOuvrir = document.getElementById("btnOuvrirSuricate");
    const boutonFermer = document.getElementById("btnFermerSuricate");
    const fenetre = document.getElementById("fenetreSuricate");
    const formulaire = document.getElementById("formulaireSuricate");
    const champNature = document.getElementById("suricateNature");
    const champAmpleur = document.getElementById("suricateAmpleur");
    const champDescription = document.getElementById("suricateDescription");
    const champEmail = document.getElementById("suricateEmail");
    const champPhotos = document.getElementById("suricatePhotos");
    const zoneCoordonnees = document.getElementById("suricateCoordonnees");
    const zonePhotos = document.getElementById("suricateListePhotos");
    const zoneMessage = document.getElementById("suricateMessage");
    const boutonEnregistrer = document.getElementById("btnEnregistrerSuricate");
    const boutonVoirListe = document.getElementById("btnVoirSignalements");
    const vueFormulaire = document.getElementById("suricateVueFormulaire");
    const vueListe = document.getElementById("suricateVueListe");
    const zoneListe = document.getElementById("suricateListeEnregistree");
    const boutonRetourFormulaire = document.getElementById("btnRetourFormulaireSuricate");
    const boutonFermerListe = document.getElementById("btnFermerListeSuricate");

    if (!boutonOuvrir || !boutonFermer || !fenetre || !formulaire ||
        !boutonVoirListe || !vueFormulaire || !vueListe || !zoneListe ||
        !boutonRetourFormulaire || !boutonFermerListe) {
        console.error("Module Suricate : éléments de l'interface introuvables.");
        return;
    }

    let positionSignalement = null;
    let fichiersSelectionnes = [];
    let urlsPhotosAffichees = [];

    function afficherMessage(texte) {
        zoneMessage.textContent = texte;
        zoneMessage.style.display = "block";
    }

    function masquerMessage() {
        zoneMessage.textContent = "";
        zoneMessage.style.display = "none";
    }

    function lireSignalements() {
        try {
            const valeur = localStorage.getItem(CLE_STOCKAGE);
            const liste = valeur ? JSON.parse(valeur) : [];
            return Array.isArray(liste) ? liste : [];
        } catch (erreur) {
            console.error("Suricate : lecture du stockage impossible.", erreur);
            return null;
        }
    }

    function creerIdentifiant() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }
        return "SUR-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    }

    function formaterDate(iso) {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return "Date inconnue";
        return date.toLocaleString("fr-FR", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        });
    }

    function libelleNature(code) {
        return ({
            0: "Balisage / Signalétique",
            1: "Conflits d’usage",
            2: "Incident / Sécurité",
            3: "Environnement"
        })[String(code)] || "Nature non renseignée";
    }

    function libelleAmpleur(code) {
        return ({
            0: "Utilisation possible",
            1: "Utilisation difficile",
            2: "Utilisation impossible"
        })[String(code)] || "Ampleur non renseignée";
    }

    function nettoyerUrlsPhotos() {
        urlsPhotosAffichees.forEach(function (url) { URL.revokeObjectURL(url); });
        urlsPhotosAffichees = [];
    }

    function creerLigne(parent, libelle, valeur) {
        const ligne = document.createElement("p");
        ligne.style.margin = "5px 0";
        const fort = document.createElement("strong");
        fort.textContent = libelle + " : ";
        ligne.appendChild(fort);
        ligne.appendChild(document.createTextNode(valeur));
        parent.appendChild(ligne);
    }

    async function afficherPhotos(signalement, conteneur) {
        if (!signalement.photos || !signalement.photos.length) return;
        const titre = document.createElement("strong");
        titre.textContent = "Photographies :";
        conteneur.appendChild(titre);
        const galerie = document.createElement("div");
        galerie.style.display = "flex";
        galerie.style.flexWrap = "wrap";
        galerie.style.gap = "8px";
        galerie.style.marginTop = "6px";
        conteneur.appendChild(galerie);

        for (const photoRef of signalement.photos) {
            const etiquette = document.createElement("div");
            etiquette.style.maxWidth = "110px";
            etiquette.style.fontSize = "0.8em";
            const nom = document.createElement("div");
            nom.textContent = photoRef.nom || "Photo";
            etiquette.appendChild(nom);
            try {
                if (typeof recupererPhotoDepuisBDD !== "function") {
                    throw new Error("Stockage photo indisponible");
                }
                const photo = await recupererPhotoDepuisBDD(photoRef.id);
                const blob = photo && photo.fichier;
                if (blob instanceof Blob) {
                    const url = URL.createObjectURL(blob);
                    urlsPhotosAffichees.push(url);
                    const image = document.createElement("img");
                    image.src = url;
                    image.alt = photoRef.nom || "Photo du signalement";
                    image.style.width = "100px";
                    image.style.height = "85px";
                    image.style.objectFit = "cover";
                    image.style.borderRadius = "6px";
                    image.style.display = "block";
                    etiquette.appendChild(image);
                } else {
                    const indisponible = document.createElement("div");
                    indisponible.textContent = "Photo indisponible";
                    etiquette.appendChild(indisponible);
                }
            } catch (erreur) {
                console.warn("Suricate : impossible de relire une photo.", erreur);
                const indisponible = document.createElement("div");
                indisponible.textContent = "Photo non consultable";
                etiquette.appendChild(indisponible);
            }
            galerie.appendChild(etiquette);
        }
    }

    async function afficherListeSignalements() {
        nettoyerUrlsPhotos();
        zoneListe.replaceChildren();
        const signalements = lireSignalements();
        if (!signalements) {
            const erreur = document.createElement("p");
            erreur.textContent = "Impossible de lire les signalements enregistrés sur ce téléphone.";
            zoneListe.appendChild(erreur);
        } else if (signalements.length === 0) {
            const vide = document.createElement("p");
            vide.textContent = "Aucun signalement n'est actuellement enregistré sur ce téléphone.";
            zoneListe.appendChild(vide);
        } else {
            const resume = document.createElement("p");
            resume.style.fontWeight = "bold";
            resume.textContent = signalements.length + (signalements.length > 1 ? " signalements enregistrés" : " signalement enregistré");
            zoneListe.appendChild(resume);

            for (const signalement of signalements.slice().reverse()) {
                const carte = document.createElement("section");
                carte.style.border = "1px solid #c9c9c9";
                carte.style.borderRadius = "8px";
                carte.style.padding = "12px";
                carte.style.margin = "10px 0";
                carte.style.background = "#fff";

                const titre = document.createElement("h4");
                titre.style.margin = "0 0 8px";
                titre.textContent = libelleNature(signalement.natureProbleme);
                carte.appendChild(titre);
                creerLigne(carte, "Date", formaterDate(signalement.dateCreation));
                creerLigne(carte, "Ampleur", libelleAmpleur(signalement.ampleurProbleme));
                creerLigne(carte, "Description", signalement.description || "—");
                creerLigne(carte, "Coordonnées", Number(signalement.latitude).toFixed(6) + " ; " + Number(signalement.longitude).toFixed(6));
                creerLigne(carte, "Courriel", signalement.email || "—");
                creerLigne(carte, "État", "Enregistré sur le téléphone — non transmis");
                await afficherPhotos(signalement, carte);
                zoneListe.appendChild(carte);
            }
        }
        vueFormulaire.classList.add("cache");
        vueListe.classList.remove("cache");
    }

    function afficherFormulaire() {
        nettoyerUrlsPhotos();
        vueListe.classList.add("cache");
        vueFormulaire.classList.remove("cache");
    }

    function ouvrirFormulaire() {
        masquerMessage();
        fichiersSelectionnes = [];
        champPhotos.value = "";
        zonePhotos.textContent = "Aucune photo sélectionnée.";
        afficherFormulaire();

        if (typeof waypointCourant === "undefined" || !waypointCourant ||
            !Number.isFinite(Number(waypointCourant.latitude)) ||
            !Number.isFinite(Number(waypointCourant.longitude))) {
            alert("Impossible d'ouvrir Suricate : les coordonnées du waypoint ne sont pas disponibles.");
            return;
        }

        positionSignalement = {
            latitude: Number(waypointCourant.latitude),
            longitude: Number(waypointCourant.longitude)
        };
        zoneCoordonnees.textContent =
            positionSignalement.latitude.toFixed(6) + " ; " +
            positionSignalement.longitude.toFixed(6);
        fenetre.classList.remove("cache");
    }

    function fermerFormulaire() {
        fenetre.classList.add("cache");
        masquerMessage();
        nettoyerUrlsPhotos();
    }

    champPhotos.addEventListener("change", function () {
        fichiersSelectionnes = Array.from(champPhotos.files || []);
        if (fichiersSelectionnes.length > 3) {
            fichiersSelectionnes = fichiersSelectionnes.slice(0, 3);
            afficherMessage("Suricate accepte au maximum trois photographies. Seules les trois premières seront conservées.");
        } else {
            masquerMessage();
        }
        zonePhotos.textContent = fichiersSelectionnes.length
            ? fichiersSelectionnes.map(function (f) { return f.name; }).join(" · ")
            : "Aucune photo sélectionnée.";
    });

    function enregistrerPhotos(idSignalement) {
        if (fichiersSelectionnes.length === 0) return Promise.resolve([]);
        if (typeof enregistrerPhotoDansBDD !== "function") {
            return Promise.reject(new Error("Le stockage photographique de CDSI69 n'est pas disponible."));
        }
        return Promise.all(fichiersSelectionnes.map(function (fichier, index) {
            const idPhoto = idSignalement + "-P" + (index + 1);
            return enregistrerPhotoDansBDD({
                id: idPhoto,
                reference: idPhoto,
                nom: fichier.name,
                type: fichier.type,
                taille: fichier.size,
                date: new Date().toISOString(),
                commentaire: "Photo du signalement Suricate",
                fichier: fichier
            }).then(function () {
                return { id: idPhoto, nom: fichier.name, type: fichier.type, taille: fichier.size };
            });
        }));
    }

    formulaire.addEventListener("submit", async function (event) {
        event.preventDefault();
        masquerMessage();
        if (!positionSignalement) {
            afficherMessage("La position du signalement n'est pas disponible. Fermez puis rouvrez le formulaire depuis un waypoint.");
            return;
        }
        if (!formulaire.reportValidity()) return;
        const signalements = lireSignalements();
        if (!signalements) {
            afficherMessage("Impossible de lire les signalements déjà enregistrés. Aucun changement n'a été effectué.");
            return;
        }

        const id = creerIdentifiant();
        boutonEnregistrer.disabled = true;
        boutonEnregistrer.textContent = "Enregistrement…";
        try {
            const photos = await enregistrerPhotos(id);
            signalements.push({
                id: id,
                dateCreation: new Date().toISOString(),
                activiteLibelle: "Randonnée pédestre",
                activiteId: null,
                natureProbleme: Number(champNature.value),
                ampleurProbleme: Number(champAmpleur.value),
                description: champDescription.value.trim(),
                email: champEmail.value.trim(),
                latitude: positionSignalement.latitude,
                longitude: positionSignalement.longitude,
                photos: photos,
                statut: "A_TRANSMETTRE",
                transmission: null
            });
            localStorage.setItem(CLE_STOCKAGE, JSON.stringify(signalements));
            alert("Signalement enregistré sur ce téléphone. Il n'a pas été transmis à Suricate.");
            formulaire.reset();
            fichiersSelectionnes = [];
            zonePhotos.textContent = "Aucune photo sélectionnée.";
            fermerFormulaire();
        } catch (erreur) {
            console.error("Suricate : erreur d'enregistrement.", erreur);
            afficherMessage("L'enregistrement n'a pas abouti : " + (erreur.message || erreur));
        } finally {
            boutonEnregistrer.disabled = false;
            boutonEnregistrer.textContent = "Enregistrer sur ce téléphone";
        }
    });

    boutonOuvrir.addEventListener("click", ouvrirFormulaire);
    boutonFermer.addEventListener("click", fermerFormulaire);
    boutonVoirListe.addEventListener("click", afficherListeSignalements);
    boutonRetourFormulaire.addEventListener("click", afficherFormulaire);
    boutonFermerListe.addEventListener("click", fermerFormulaire);
})();
