# Faurie AutoConnect — paramétrage Castels

28 novembre 2026 — **implémenté et non publié ; catalogue authentifié non testé.**

## Résultat livré

- Une entrée **Faurie AutoConnect — Castels** dans Paramètres API, avec le portail exact https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR.
- Saisie utilisateur/mot de passe masqué, enregistrement explicite, modification par remplacement, annulation et suppression confirmée.
- Statut **Non configuré / Configuré**, erreur distincte **Statut indisponible** ; date du dernier enregistrement. « Configuré » ne signifie pas connecté.
- Aucun bouton de test trompeur : catalogue authentifié explicitement non testé et blocage affiché. Une réponse publique n'est pas une preuve d'accès au catalogue.
- Aucun ajout au sélecteur fournisseur ni à Top Prix ; aucun panier, commande, devis fournisseur ou appel d'authentification/consultation Faurie.

## Sécurité et réutilisation

- Réutilisation du chiffrement authentifié AES-256-GCM et du coffre `integration_credentials` d'IXELLIO/Districash ; clé serveur `IXELLIO_ENCRYPTION_KEY` déjà configurée (existence vérifiée, valeur jamais lue).
- Espace de stockage Faurie indépendant : `faurie:<siteId>` ; aucun identifiant IXELLIO/Districash réutilisé, aucun repli vers un autre garage.
- Castels correspond au site existant de code `castillon`, confirmé par le référentiel de sites ; aucun nouveau site créé ni renommé. Lalinde exclu de l'entrée et refusé côté serveur.
- Chaque fonction exige la session gérée, un utilisateur actif, le rôle administrateur existant `manager`, le site Castels actif visible sous les droits utilisateur, puis `user_can_access_site`. Le stockage privilégié n'est chargé qu'après ces contrôles.
- Le statut lit seulement `updated_at`, jamais les champs chiffrés ; aucun identifiant/mot de passe renvoyé, aucun déchiffrement, aucune journalisation ajoutée. Les erreurs de stockage/chiffrement sont génériques.
- Saisie bornée et validée côté serveur ; mot de passe conservé tel que saisi, champs vides refusés ; champ mot de passe effacé après action/annulation ; verrou local contre les doubles clics.
- Contrôle réel du coffre existant : RLS activée, aucune politique d'accès utilisateur ; droits directs navigateur bloqués malgré des GRANT historiques. Aucune modification des droits ou migration nécessaire.
- Middleware d'authentification et protection anti-CSRF existants conservés. Aucune nouvelle route publique.

## Actions réellement exécutées et vérifications

- Inspection des réglages IXELLIO/Districash, du chiffrement, des droits serveur, de la note de l'étape 1 et des protections de la table.
- Lectures limitées des métadonnées de sites, des colonnes/droits/politiques du coffre et des noms de secrets ; aucune lecture de valeurs de secrets.
- **39 tests serveur réussis**, dont **17 tests Faurie** : session absente, administrateur, état actif, accès garage, erreurs de contrôles, Lalinde refusé avant accès au coffre, chiffrement des deux champs, provider isolé, save → statut rechargé → suppression, projection sans secrets, erreurs assainies, aucun appel réseau Faurie.
- **13 tests ciblés IXELLIO/Districash réussis** : 52 tests exécutés au total, sans appel réel fournisseur.
- Page réelle ouverte sous le compte autorisé du demandeur : statut **Non configuré**, blocage catalogue visible, mot de passe masqué, bouton d'enregistrement inactif tant que les champs sont vides ; même statut après rechargement.
- Vérification visuelle ordinateur et téléphone (390 px), aucun débordement horizontal ni erreur JavaScript observée ; compilation automatique OK, diff sans erreurs d'espacement.
- Aucune écriture réelle d'identifiants ni de données métier ; aucun email, test Lalinde ou publication.

## Blocage et limites

La méthode officiellement autorisée d'authentification et de consultation serveur du compte Castels reste indisponible dans les éléments vérifiés. Aucun endpoint ou formulaire n'est inventé, aucune session personnelle de navigateur récupérée, aucun succès simulé.

Le GET public HTTP 200 constaté lors de l'étape 1 reste seulement un constat historique du portail public. Aucun nouveau GET Faurie ni test catalogue n'a été exécuté pendant ce paramétrage. Prix, remises, stock, dimension 195/65 R15 et références 7711647762 / 7711700174 restent non relevés.

**Prochaine étape :** obtenir auprès de Faurie / Reynolds & Reynolds la méthode serveur autorisée et ses lectures documentées. Si le couple utilisateur/mot de passe est applicable, le saisir uniquement dans cette entrée sécurisée, jamais dans le chat. Si l'accès officiel requiert API/SSO/MFA, adapter ce paramétrage au contrat fourni plutôt que présumer que le mot de passe suffit.

La sauvegarde d'un vrai compte Faurie n'a pas été exercée faute d'identifiants disponibles ; le cycle de stockage est testé avec un coffre simulé. Le contrôle navigateur réel couvre la lecture du statut et l'écran non configuré, pas une connexion Faurie ni un compte enregistré. Publication à piloter explicitement par le demandeur.

## Coût

À 16:09 UTC, l'outil de coûts attribuait **4,60 crédits à cette demande en cours**, montant provisoire avant clôture, hors coûts de fonctionnement Cloud. Le dernier relevé est communiqué dans le retour final. Aucun appel IA métier ou fournisseur Faurie n'a été effectué.