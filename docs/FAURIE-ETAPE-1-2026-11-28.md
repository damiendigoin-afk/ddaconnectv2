# Faurie — étape 1 : test isolé, Castels uniquement

Date : 28 novembre 2026. **Résultat : accès public disponible, consultation catalogue authentifiée bloquée.**

## Périmètre et actions effectivement exécutées

- Inspection du code existant : aucun connecteur Autoconnect/Faurie n'a été trouvé. Les mentions Faurie existantes concernent essentiellement les documents et l'identification des fournisseurs, pas un accès au catalogue.
- Inventaire des connexions accessibles : Gmail, Drive et Sheets uniquement ; aucune connexion Faurie applicable. Aucune connexion liée ou créée.
- Inventaire des noms de secrets uniquement : aucun secret dédié Faurie/Autoconnect. Aucune valeur lue, copiée ou affichée.
- Une requête SELECT a vérifié uniquement l'existence d'une entrée `integration_credentials` dont le provider contient Faurie, Autoconnect ou Reyrey : résultat `false`. Aucun identifiant chiffré ni renseignement historique récupéré. Aucun compte Districash/IXELLIO réutilisé pour Faurie.
- Un GET anonyme du portail exact `https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR`, depuis l'environnement de travail du projet, a répondu **HTTP 200**. Aucun cookie, Authorization ou identifiant fourni ; aucune redirection suivie.
- Lecture supplémentaire de cette même page publique par l'outil de consultation web : titre/contenu Autoconnect, entrée « Connexion », présentation publique et actualités. Ce résultat n'est pas une preuve d'authentification, de rattachement au compte Castels ou de catalogue.

**Distinction importante :** le GET a été tenté depuis l'environnement serveur de travail du projet, pas via une nouvelle fonction de l'application ni depuis le serveur publié. Aucun test catalogue depuis DDA Connect n'a pu être exécuté faute d'accès et de protocole autorisé. Aucune route de diagnostic artificielle n'a été ajoutée pour masquer ce blocage.

Pas de login tenté, pas de session navigateur récupérée, pas de recherche de chemins API supposés, pas de formulaire soumis, pas de panier, commande, devis fournisseur ou email. Aucune écriture en base. Aucun test Lalinde (accès annoncé à partir du 2 janvier 2027). Aucune activation fournisseur, aucun changement du sélecteur ou de Top Prix, aucune publication.

## Relevé demandé : état réel

| Recherche / référence témoin | Marque / modèle | Indices | Saison | Tarif catalogue | Prix d'achat | Stock | Résultat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dimension 195/65 R15 | Non relevés | Non relevés | Non identifiée | Non relevé | Non relevé | Non relevé | Recherche catalogue non exécutée |
| 7711647762 | Non relevés | Non relevés | Non identifiée | Non relevé | Non relevé | Non relevé | Référence non consultée |
| 7711700174 | Non relevés | Non relevés | Non identifiée | Non relevé | Non relevé | Non relevé | Référence non consultée |

« Non relevé » ne signifie ni stock nul ni produit absent. Aucune association de ces références à une dimension, marque ou saison n'est présumée. La comparaison avec le portail connecté est **non réalisée** ; aucun prix ni disponibilité n'est simulé.

## Mécanismes réutilisables et limites

- `districash.functions.ts` / `districash-store.server.ts` : configuration par site, secrets chiffrés déchiffrés uniquement côté serveur, contrôle d'accès et compte explicite. Le chargement d'un compte ne doit jamais utiliser un autre site en secours.
- `districash-session.server.ts` : hôte et chemins autorisés explicitement, redirections manuelles, tentative de connexion unique, preuve de catalogue exigée plutôt qu'un simple HTTP 200. Les routes panier et les fonctions enregistrant le statut de test ne doivent pas être utilisées dans ce test sans écriture.
- Consultations CentralePneus / `tire-top-price-source.ts` : résultat provenant d'une offre réelle, dimension/indices/saison séparés, distinction de la base de prix. Une source publique CentralePneus n'est pas une autorisation d'accès au catalogue privé Faurie.
- Le protocole Districash ne peut pas être transposé à Autoconnect sans documentation : aucune URL de login/recherche, méthode ou champ d'authentification Faurie n'est inventé.

## Configuration sécurisée nécessaire avant le test catalogue

1. Faire confirmer par Faurie/Reynolds & Reynolds le mode officiellement autorisé pour une consultation **serveur** du catalogue et du stock du **compte Castels** : API/export officiel ou authentification portail automatisée expressément autorisée, endpoints de lecture, documentation, restrictions, MFA éventuel et signification des prix/du stock. Un accès manuel au portail ne prouve pas cette autorisation.
2. Si un accès API est fourni, enregistrer la clé côté serveur dans **Project Settings → Secrets**, jamais dans le chat, le code, un fichier commité ou le navigateur. Aucun nom de clé ni format d'authentification ne doit être considéré comme contractuel avant la documentation du fournisseur.
3. Si le fournisseur autorise le couple identifiant/mot de passe, préparer ensuite une configuration manager sécurisée dédiée au site Castels, suivant le stockage chiffré par site déjà utilisé pour Districash ; aucune interface Faurie de saisie n'existe à ce stade. Ne pas saisir Faurie dans les réglages Districash. Aucun secret ni compte n'est créé pour l'instant.
4. Lier explicitement le compte fournisseur au site Castels ; interdire Lalinde et tout repli intersite. Vérifier droits utilisateur, état actif et accès au site avant chargement du secret. Ne pas utiliser de cookies exportés d'une session personnelle.

**Prochaine action unique : obtenir le mode d'accès serveur officiel et l'accès catalogue Castels auprès de Faurie.** Les informations de connexion doivent ensuite être configurées par le mécanisme sécurisé approprié, sans communication en clair.

## Test à reprendre après levée du blocage

- Une seule session si nécessaire ; requêtes de lecture documentées uniquement ; hôte/chemins exacts autorisés, délai et taille bornés, pas de retry ni suivi automatique des redirections. Arrêt en cas de login non prouvé, MFA/captcha ou accès refusé.
- Lire 195/65 R15 et les deux références témoins ; relever par ligne référence exacte, désignation, marque/modèle, indices, saison seulement explicitement identifiable, tarif catalogue et prix d'achat distincts avec HT/TTC/devise explicitement établis, stock et périmètre du stock.
- Comparer avec le portail connecté du même compte Castels, au même instant autant que possible : remises compte, quantités, conditions promotionnelles, agences/dépôts, disponibilité et changements de tarifs peuvent expliquer des variations. Ne pas convertir ni calculer un prix d'achat depuis le tarif catalogue sans règle officielle.
- Retourner un résultat assaini seulement ; ne pas enregistrer d'offre/devis ni de statut fournisseur, ne pas activer Faurie.

## Vérifications et limites

Aucun code applicatif n'est modifié : seules cette note et la liste de tâches sont ajoutées/actualisées. Aucun test de parseur Faurie n'est inventé sans contrat ni réponse catalogue. Tests unitaires/types non relancés pour ces modifications documentaires ; l'état de compilation automatique sera vérifié avant clôture. `bun.lock` était déjà modifié avant cette action et reste exclu du commit de cette demande.

Les étapes suivantes (fournisseur autonome, Top Prix, six cases gamme × saison et alternatives) restent hors périmètre et ne sont pas implémentées.