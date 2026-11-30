// Copy for the Tunisia market-data page, in English (/tunisia) and French (/tunisie).
// Claims stay within what Veyora delivers or has announced: feeds marked "coming soon"
// are not live yet, and the free tools are "in preparation" until there is enough data.

export type TunisiaLang = 'en' | 'fr';

type Card = { title: string; text: string; foot: string };

export type TunisiaCopy = {
  lang: TunisiaLang;
  path: string;
  meta: { title: string; description: string; ogTitle: string };
  breadcrumb: string;
  hero: { spec: string; chip: string; title: string; sub: string; primary: string; secondary: string; note: string };
  datasets: { spec: string; specRight: string; title: string; sub: string; head: [string, string, string, string, string]; records: string; newFeed: string; coming: string; active: string; from: string; perMonth: string; fields: string; open: string };
  verticals: Record<string, string>;
  frequency: Record<string, string>;
  buyers: { spec: string; specRight: string; chip: string; title: string; cards: Card[] };
  tools: { spec: string; specRight: string; chip: string; title: string; sub: string; badge: string; cards: Card[]; cta: string; ctaNote: string };
  details: { spec: string; label: string; title: string; items: { q: string; a: string }[] };
  cta: { label: string; title: string; primary: { href: string; label: string }; secondary: { href: string; label: string }; note: string };
  switchLabel: string;
  // Feed descriptions in this language; the catalogue's English text is used when missing.
  feedText?: Record<string, string>;
};

export const TUNISIA_COPY: Record<TunisiaLang, TunisiaCopy> = {
  en: {
    lang: 'en',
    path: '/tunisia',
    meta: {
      title: 'Tunisia Market Data — Car Prices, Real Estate & Retail Prices | Veyora',
      description:
        'Structured data on the Tunisian market: used and new car prices, property for sale and rent, electronics prices. Daily feeds by SFTP, S3, Snowflake, webhook or API.',
      ogTitle: 'Tunisian market data for better decisions — Veyora',
    },
    breadcrumb: 'Tunisia market data',
    hero: {
      spec: 'Tunisia / 01',
      chip: 'Tunisian market data',
      title: 'Data on the Tunisian market, ready to use.',
      sub: 'Car, property and retail prices from the sites Tunisians actually use, cleaned and delivered every day.',
      primary: 'See the datasets',
      secondary: 'Talk to us',
      note: 'Prices in TND · Asset facts only, no personal data · Delivery by SFTP, S3, GCS, Snowflake, webhook or API',
    },
    datasets: {
      spec: 'Datasets · Tunisia',
      specRight: 'Cars · Real estate · Retail · Jobs · Finance',
      title: 'Tunisian datasets',
      sub: 'Each feed is one source, normalised to a shared schema per vertical so you can combine them. Feeds marked “coming soon” can be reserved now and start delivering as soon as they go live.',
      head: ['#', 'Source / Domain', 'Records', 'Status · Meta', 'What you get'],
      records: 'Records',
      newFeed: 'New',
      coming: 'Coming soon',
      active: 'Active',
      from: 'From',
      perMonth: '/month',
      fields: 'Fields',
      open: 'Dataset page',
    },
    verticals: { cars: 'Cars', real_estate: 'Real estate', jobs: 'Jobs', retail: 'Retail prices', analytics: 'Finance', finance: 'Finance', reviews: 'Reviews' },
    frequency: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' },
    buyers: {
      spec: 'Use cases / 02',
      specRight: 'Who buys Tunisian market data',
      chip: 'Built for decisions',
      title: 'Who uses it',
      cards: [
        { title: 'Leasing companies', text: 'Residual values for car contracts and resale prices for returned or repossessed vehicles, from thousands of real asking prices.', foot: 'Residual value · Remarketing' },
        { title: 'Insurers', text: 'An independent market value per car to set sums insured and check inflated motor claims.', foot: 'Sum insured · Claims' },
        { title: 'Banks', text: 'Collateral values for car loans and mortgages, and price trends by governorate to watch a portfolio.', foot: 'Collateral · Risk' },
        { title: 'Dealers and importers', text: 'Trade-in prices, competitor stock and new-car list price changes, brand by brand.', foot: 'Pricing · Competition' },
        { title: 'Developers and agencies', text: 'Asking price per m² and rent by city and neighbourhood before buying land or setting a price.', foot: 'Price per m² · Rent' },
        { title: 'Analysts and researchers', text: 'Clean, dated time series for studies, press and donor-funded programmes, with the method documented.', foot: 'Studies · Indices' },
      ],
    },
    tools: {
      spec: 'Free tools / 03',
      specRight: 'In preparation',
      chip: 'Free for everyone',
      title: 'Free market tools, coming next',
      sub: 'We publish these for free once each feed has enough history to give reliable numbers. Create a free account and you will be told when they open.',
      badge: 'In preparation',
      cards: [
        { title: 'Veyora Auto Index Tunisia', text: 'A monthly used-car price index: median asking price by brand, model, age and governorate, and how fast prices move.', foot: 'Monthly · Free' },
        { title: 'Car value checker', text: 'Enter a make, model, year and mileage and get a price range based on comparable listings, with a “good deal” score.', foot: 'Make · Model · Year · Km' },
        { title: 'Rent and price-per-m² map', text: 'Rent and sale prices per m² by delegation: Tunis, Ariana, La Marsa, Sousse, Sfax, Nabeul, Monastir and more.', foot: 'Quarterly · Free' },
      ],
      cta: 'Create a free account',
      ctaNote: 'No credit card required',
    },
    details: {
      spec: 'Details / 04',
      label: 'Questions about Tunisian data',
      title: 'How it works',
      items: [
        { q: 'Which Tunisian sites do you cover?', a: 'Cars: automobile.tn (used ads and new-car list prices) and Tayara. Real estate: Mubawab, Tecnocasa, Menzili, Afariat and Tayara. Retail prices: Mytek and Tunisianet. Jobs: Tanitjobs, Keejob and EmploiTunisie. Finance: the Bourse de Tunis (BVMT). Need another site? We build custom feeds for any public website.' },
        { q: 'What exactly is in a record?', a: 'Facts about the asset: for a car, make, model, version, year, mileage, fuel, gearbox, asking price in TND and governorate; for a property, transaction type, property type, area, rooms, price, price per m² and location; for a product, name, brand, category, price, old price and stock. Every record keeps its source URL and the date it was seen.' },
        { q: 'Do you collect personal data?', a: 'No. The Tunisian feeds carry facts about cars, properties and products only. Seller names, phone numbers and photos of people are not part of the schema, in line with Organic Law 2004-63 on personal data.' },
        { q: 'How is the data delivered?', a: 'Daily, weekly or monthly snapshots in CSV, JSON or Parquet, delivered to your SFTP server, Amazon S3, Google Cloud Storage, Snowflake, a webhook, or pulled through the API. Every delivery is logged in your dashboard.' },
        { q: 'How much does it cost?', a: 'Each Tunisian feed has its own monthly price, shown in the table above, starting at €60 per month. Payment is by card in EUR. For institutions that need a yearly contract, an invoice or a custom scope, contact us.' },
        { q: 'Can I get a sample first?', a: 'Yes. Live feeds have a free sample on their dataset page. For feeds that are coming soon, ask us and we will send one as soon as the first snapshot is ready.' },
      ],
    },
    cta: {
      label: 'Tunisian market data · Cars · Real estate · Retail',
      title: 'Make decisions on real market prices.',
      primary: { href: '/signup', label: 'Create a free account' },
      secondary: { href: '/support', label: 'Talk to us' },
      note: 'Free account · Samples on every live feed · No credit card required',
    },
    switchLabel: 'Version française',
  },

  fr: {
    lang: 'fr',
    path: '/tunisie',
    meta: {
      title: 'Données du marché tunisien — prix voitures, immobilier, prix retail | Veyora',
      description:
        'Données structurées sur le marché tunisien : prix des voitures d’occasion et neuves, immobilier à vendre et à louer, prix de l’électronique. Flux quotidiens par SFTP, S3, Snowflake, webhook ou API.',
      ogTitle: 'Données du marché tunisien pour mieux décider — Veyora',
    },
    breadcrumb: 'Données du marché tunisien',
    hero: {
      spec: 'Tunisie / 01',
      chip: 'Données du marché tunisien',
      title: 'Les données du marché tunisien, prêtes à l’emploi.',
      sub: 'Prix des voitures, de l’immobilier et du retail, issus des sites que les Tunisiens utilisent vraiment, nettoyés et livrés chaque jour.',
      primary: 'Voir les jeux de données',
      secondary: 'Nous contacter',
      note: 'Prix en TND · Données sur les biens uniquement, aucune donnée personnelle · Livraison SFTP, S3, GCS, Snowflake, webhook ou API',
    },
    datasets: {
      spec: 'Jeux de données · Tunisie',
      specRight: 'Automobile · Immobilier · Retail · Emploi · Finance',
      title: 'Jeux de données tunisiens',
      sub: 'Chaque flux correspond à une source, normalisée dans un schéma commun par secteur pour pouvoir les combiner. Les flux « bientôt disponibles » peuvent être réservés dès maintenant et commencent à livrer dès leur ouverture.',
      head: ['#', 'Source / Domaine', 'Annonces', 'Statut · Infos', 'Contenu'],
      records: 'Annonces',
      newFeed: 'Nouveau',
      coming: 'Bientôt disponible',
      active: 'Actif',
      from: 'À partir de',
      perMonth: '/mois',
      fields: 'Champs',
      open: 'Fiche du jeu de données',
    },
    verticals: { cars: 'Automobile', real_estate: 'Immobilier', jobs: 'Emploi', retail: 'Prix retail', analytics: 'Finance', finance: 'Finance', reviews: 'Avis' },
    frequency: { daily: 'Quotidien', weekly: 'Hebdomadaire', monthly: 'Mensuel' },
    buyers: {
      spec: 'Usages / 02',
      specRight: 'Qui achète des données du marché tunisien',
      chip: 'Pour décider',
      title: 'À qui ça sert',
      cards: [
        { title: 'Sociétés de leasing', text: 'Valeurs résiduelles pour les contrats auto et prix de revente des véhicules restitués ou saisis, à partir de milliers de prix réels.', foot: 'Valeur résiduelle · Revente' },
        { title: 'Assureurs', text: 'Une valeur de marché indépendante par véhicule pour fixer les capitaux assurés et vérifier les sinistres auto gonflés.', foot: 'Capital assuré · Sinistres' },
        { title: 'Banques', text: 'Valeur des garanties pour les crédits auto et immobiliers, et tendances de prix par gouvernorat pour suivre un portefeuille.', foot: 'Garanties · Risque' },
        { title: 'Concessionnaires et importateurs', text: 'Prix de reprise, stock des concurrents et évolution des prix catalogue du neuf, marque par marque.', foot: 'Prix · Concurrence' },
        { title: 'Promoteurs et agences', text: 'Prix demandé au m² et loyers par ville et par quartier, avant d’acheter un terrain ou de fixer un prix.', foot: 'Prix au m² · Loyers' },
        { title: 'Analystes et chercheurs', text: 'Des séries datées et propres pour les études, la presse et les programmes financés par les bailleurs, avec une méthode documentée.', foot: 'Études · Indices' },
      ],
    },
    tools: {
      spec: 'Outils gratuits / 03',
      specRight: 'En préparation',
      chip: 'Gratuit pour tous',
      title: 'Outils gratuits, bientôt en ligne',
      sub: 'Nous les publions gratuitement dès que chaque flux a assez d’historique pour donner des chiffres fiables. Créez un compte gratuit pour être prévenu à leur ouverture.',
      badge: 'En préparation',
      cards: [
        { title: 'Veyora Auto Index Tunisie', text: 'Un indice mensuel des prix de l’occasion : prix médian demandé par marque, modèle, âge et gouvernorat, et vitesse d’évolution des prix.', foot: 'Mensuel · Gratuit' },
        { title: 'Combien vaut ma voiture ?', text: 'Indiquez la marque, le modèle, l’année et le kilométrage pour obtenir une fourchette de prix basée sur des annonces comparables, avec un score « bonne affaire ».', foot: 'Marque · Modèle · Année · Km' },
        { title: 'Carte des loyers et des prix au m²', text: 'Loyers et prix de vente au m² par délégation : Tunis, Ariana, La Marsa, Sousse, Sfax, Nabeul, Monastir et plus.', foot: 'Trimestriel · Gratuit' },
      ],
      cta: 'Créer un compte gratuit',
      ctaNote: 'Sans carte bancaire',
    },
    details: {
      spec: 'Détails / 04',
      label: 'Questions sur les données tunisiennes',
      title: 'Comment ça marche',
      items: [
        { q: 'Quels sites tunisiens couvrez-vous ?', a: 'Automobile : automobile.tn (annonces d’occasion et prix catalogue du neuf) et Tayara. Immobilier : Mubawab, Tecnocasa, Menzili, Afariat et Tayara. Prix retail : Mytek et Tunisianet. Emploi : Tanitjobs, Keejob et EmploiTunisie. Finance : la Bourse de Tunis (BVMT). Besoin d’un autre site ? Nous construisons des flux sur mesure pour tout site public.' },
        { q: 'Que contient exactement une ligne ?', a: 'Des faits sur le bien : pour une voiture, marque, modèle, version, année, kilométrage, carburant, boîte, prix demandé en TND et gouvernorat ; pour un bien immobilier, type de transaction, type de bien, surface, pièces, prix, prix au m² et localisation ; pour un produit, nom, marque, catégorie, prix, ancien prix et stock. Chaque ligne garde l’URL source et la date de collecte.' },
        { q: 'Collectez-vous des données personnelles ?', a: 'Non. Les flux tunisiens ne contiennent que des faits sur les voitures, les biens et les produits. Les noms des vendeurs, les numéros de téléphone et les photos de personnes ne font pas partie du schéma, conformément à la loi organique 2004-63 sur les données personnelles.' },
        { q: 'Comment les données sont-elles livrées ?', a: 'Instantanés quotidiens, hebdomadaires ou mensuels en CSV, JSON ou Parquet, livrés sur votre serveur SFTP, Amazon S3, Google Cloud Storage, Snowflake, un webhook, ou récupérés par API. Chaque livraison est tracée dans votre tableau de bord.' },
        { q: 'Combien ça coûte ?', a: 'Chaque flux tunisien a son propre prix mensuel, indiqué dans le tableau ci-dessus, à partir de 60 € par mois. Le paiement se fait par carte en EUR. Pour les institutions qui ont besoin d’un contrat annuel, d’une facture ou d’un périmètre sur mesure, contactez-nous.' },
        { q: 'Puis-je avoir un échantillon ?', a: 'Oui. Les flux actifs ont un échantillon gratuit sur leur fiche. Pour les flux bientôt disponibles, demandez-le et nous l’envoyons dès que le premier instantané est prêt.' },
      ],
    },
    cta: {
      label: 'Données du marché tunisien · Automobile · Immobilier · Retail',
      title: 'Décidez sur les vrais prix du marché.',
      primary: { href: '/signup', label: 'Créer un compte gratuit' },
      secondary: { href: '/support', label: 'Nous contacter' },
      note: 'Compte gratuit · Échantillon sur chaque flux actif · Sans carte bancaire',
    },
    switchLabel: 'English version',
    feedText: {
      tayara: 'Annonces de voitures d’occasion de tayara.tn, le premier site de petites annonces en Tunisie : prix demandé en TND, gouvernorat et délégation.',
      automobiletn: 'Annonces de voitures d’occasion d’automobile.tn, le site auto le plus visité de Tunisie : marque, modèle, version, année, kilométrage, carburant, boîte, prix demandé en TND et gouvernorat.',
      automobiletn_neuf: 'Prix catalogue officiels de toutes les voitures neuves vendues en Tunisie, par marque, modèle et finition, avec l’évolution mensuelle des prix.',
      tayara_immo: 'Biens à vendre et à louer sur tayara.tn : type, surface, pièces, prix demandé en TND, gouvernorat et délégation. Les coordonnées des vendeurs sont retirées.',
      mubawab_tn: 'Appartements, maisons, villas et terrains à vendre et à louer sur mubawab.tn, avec le prix au m² par ville et par quartier.',
      tecnocasa_tn: 'Annonces du réseau d’agences Tecnocasa en Tunisie : vente et location, surface, pièces, prix et localisation.',
      menzili: 'Petites annonces immobilières de menzili.tn : vente et location avec surface, pièces, prix et délégation.',
      afariat: 'Annonces immobilières et automobiles d’afariat.com, normalisées dans le même schéma que les autres flux tunisiens.',
      mytek: 'Prix et disponibilité quotidiens de tout le catalogue mytek.tn (smartphones, PC portables, TV, électroménager), avec promotions et historique des prix.',
      tunisianet: 'Prix et disponibilité quotidiens du catalogue tunisianet.com.tn, alignés sur le même schéma produit que Mytek pour comparer les prix.',
      tanitjobs: 'Offres d’emploi tunisiennes de tanitjobs.com : intitulé du poste, entreprise, secteur, type de contrat et localisation.',
      keejob: 'Offres d’emploi de keejob.com : intitulé du poste, entreprise, localisation et date de publication.',
      emploitunisie: 'Offres du portail emploitunisie.com : intitulé du poste, entreprise, localisation et date de publication.',
      bvmt: 'Données de la Bourse de Tunis : cours quotidiens, volumes et indices des sociétés cotées.',
    },
  },
};
