/**
 * The texts in French, the default language.
 * The other languages have the same keys.
 */
export const fr = {
  /**
   * The title of the tab and the text under it in search results.
   */
  meta: {
    title: 'Bookie, page d’accueil',
    description: 'Le logiciel de réservation des salons, cabinets, restaurants et terrains. Vos clients choisissent une heure libre. Vous n’avez plus qu’à dire oui.',
  },
  /**
   * What shows in place of a page that doesn't exist or that failed.
   */
  problem: { missing: 'Cette page n’existe pas', failed: 'Une erreur est survenue', home: 'Retour à l’accueil' },

  //#region Example salon

  /**
   * What sits between two parts of a line, such as a name and a service.
   */
  comma: ', ',
  salon: 'Salon Yasmine',
  /**
   * The people of the example salon and its customers.
   */
  people: {
    dora: 'Dora',
    sami: 'Sami',
    amel: 'Amel',
    ines: 'Inès',
    yasmine: 'Yasmine',
    hana: 'Hana',
    leila: 'Leïla',
    maya: 'Maya',
    salma: 'Salma',
    rim: 'Rim',
    karim: 'Karim',
    youssef: 'Youssef',
    selim: 'Selim',
    adem: 'Adem',
    walid: 'Walid',
    wafa: 'Wafa',
    nour: 'Nour',
    sonia: 'Sonia',
    aya: 'Aya',
    meriem: 'Meriem',
    lina: 'Lina',
    farah: 'Farah',
    olfa: 'Olfa',
  },
  haircut: { name: 'Coupe', duration: '45 min', price: '35 DT' },
  blowDry: { name: 'Brushing', duration: '30 min', price: '20 DT' },
  colour: { name: 'Couleur', duration: '120 min', price: '140 DT' },
  /**
   * Services shown by their name only.
   */
  services: { cutAndBeard: 'Coupe et barbe', massage: 'Massage', hotStones: 'Pierres chaudes', manicure: 'Manucure', gelNails: 'Vernis gel' },
  days: { mon: 'lun', tue: 'mar', wed: 'mer', thu: 'jeu', fri: 'ven', sat: 'sam', sun: 'dim' },
  thursday: 'Jeudi 18 mars',
  /**
   * Words of the product that several sections show.
   */
  words: {
    with: 'Avec',
    price: 'Prix',
    service: 'Service',
    services: 'Services',
    time: 'Heure',
    break: 'Pause',
    free: 'Libre',
    day: 'Jour',
    week: 'Semaine',
    month: 'Mois',
    team: 'Équipe',
    yourPage: 'Votre page',
    approve: 'Accepter',
    decline: 'Refuser',
    waiting: 'En attente',
    confirmed: 'Confirmé',
    newRequest: 'Nouvelle demande',
    booked: 'C’est réservé',
  },

  //#endregion

  //#region Navigation

  nav: {
    label: 'Principal',
    home: 'Bookie, accueil',
    menu: 'Menu',
    try: 'Essayer',
    page: 'Votre page',
    features: 'Fonctions',
    pricing: 'Tarifs',
    questions: 'Questions',
    signIn: 'Connexion',
    start: 'Commencer',
  },
  /**
   * The two buttons of the first and last sections.
   */
  actions: { signUp: 'Créer mon compte', try: 'Essayer une réservation' },

  //#endregion

  //#region Sections

  hero: {
    /**
     * The slogan, cut where its two small pictures go.
     */
    title: { first: ['Agenda', 'complet.'], second: ['Esprit', 'tranquille.'] },
    text: 'Le logiciel de réservation des salons, cabinets, restaurants et terrains. Vos clients choisissent une heure libre. Vous n’avez plus qu’à dire oui.',
    search: 'Rechercher',
    menu: { calendar: 'Agenda', requests: 'Demandes', customers: 'Clients', services: 'Services', team: 'Équipe', hours: 'Horaires' },
    month: 'Mars 2027',
    weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
    today: 'Aujourd’hui',
    book: 'Réservation',
    roles: { hair: 'Coiffure', barber: 'Barbier', massage: 'Massage', nails: 'Ongles' },
    request: 'Demande',
    visit: 'Troisième visite',
    when: 'Jeudi 18 mars, 14:00',
    messageLabel: 'Son message',
    message: 'Juste les pointes, merci.',
    before: 'Avant',
    history: ['12 février', '8 janvier'],
  },
  beforeAfter: {
    badge: 'Avant et après',
    title: ['Réserver prenait dix messages.', 'Maintenant, un lien suffit.'],
    messages: 'Messages',
    unread: '5 non lus',
    chat: ['Bonjour, vous êtes libre jeudi\u00a0?', 'Je peux venir à 17 h plutôt que 16 h\u00a0?', 'Ou vendredi, après le travail\u00a0?', 'Vous avez vu mon message\u00a0?', 'Appel manqué'],
    before: { title: 'Avant.', text: 'Les messages arrivent quand vous avez les mains prises.' },
    booked: 'Hana a réservé jeudi 14:00',
    bookedFrom: 'Depuis votre page, sans message',
    after: { title: 'Avec Bookie.', text: 'Votre page montre vos heures libres, jour et nuit.' },
    calm: { title: 'Vous n’êtes plus interrompu.', text: 'Les demandes attendent dans Bookie. Vous répondez entre deux clients.' },
    single: { title: 'Une heure, un seul client.', text: 'Deux personnes demandent à la même seconde\u00a0? Une seule obtient l’heure.' },
    reminder: { title: 'Vos clients n’oublient pas.', text: 'Un e-mail de rappel part tout seul, 24 heures avant chaque visite.' },
  },
  try: {
    badge: 'Essayer',
    title: ['Allez-y, réservez une coupe.', 'D’abord le téléphone de votre cliente, puis votre bureau.'],
    open: 'Ouvert jusqu’à 19:00',
    /**
     * `{time}` is the time chosen on the phone.
     */
    ask: 'Demander {time}',
    again: 'Recommencer',
    sent: 'Demande envoyée',
    yourDay: 'Votre journée',
    who: 'Dora, jeudi 18 mars',
    waiting: 'Hana, en attente',
    /**
     * What the desk says before a request, while it waits, and once it's accepted.
     */
    empty: { title: 'Aucune demande', text: 'Réservez sur le téléphone, la demande arrive ici.' },
    held: 'L’heure est bloquée jusqu’à votre réponse.',
    done: { title: 'C’est dans l’agenda', text: 'Hana est prévenue. Personne d’autre ne peut prendre l’heure.' },
    note: 'C’est un salon d’exemple\u00a0: rien n’est réellement réservé.',
  },
  page: {
    badge: 'Votre page',
    title: ['Une page de réservation qui vous ressemble.', 'Votre nom, votre photo, vos couleurs, vos services.'],
    layout: 'Disposition',
    layouts: { classic: 'Classique', side: 'Latérale', reversed: 'Inversée', stacked: 'Empilée' },
    customise: 'Personnaliser',
    trade: 'Métier',
    colour: 'Couleur',
    colours: { purple: 'Violet', earth: 'Terre', green: 'Vert', blue: 'Bleu', black: 'Noir' },
    nameStyle: 'Style du nom',
    fonts: { elegant: 'Élégant', modern: 'Moderne' },
    corners: 'Coins',
    cornerNames: { square: 'Droits', soft: 'Doux', round: 'Ronds' },
    details: 'Détails',
    lists: { list: 'Liste', cards: 'Cartes' },
    cover: 'Couverture',
    covers: { colour: 'Couleur', photo: 'Photo' },
    position: 'Position du nom',
    positions: { start: 'À gauche', centre: 'Centré' },
    show: 'Afficher',
    shown: { logo: 'Logo', line: 'Phrase d’accueil', durations: 'Durées', prices: 'Prix' },
    book: 'Réserver',
    trades: {
      salon: {
        tab: 'Salon',
        name: 'Salon Yasmine',
        line: 'Coiffure, soins et ongles',
        title: 'Choisissez un soin',
        services: [
          { name: 'Coupe', duration: '45 min', price: '35 DT' },
          { name: 'Brushing', duration: '30 min', price: '20 DT' },
          { name: 'Couleur', duration: '120 min', price: '140 DT' },
        ],
        rule: 'Vos clientes choisissent leur coiffeuse, ou la première disponible.',
      },
      restaurant: {
        tab: 'Restaurant',
        name: 'Dar Lella',
        line: 'Cuisine tunisienne de saison',
        title: 'Combien serez-vous\u00a0?',
        services: [
          { name: 'Table pour 2', duration: '1 h 30', price: 'Libre' },
          { name: 'Table pour 4', duration: '2 h', price: 'Libre' },
          { name: 'Grande table, 8 personnes', duration: '2 h 30', price: 'Libre' },
        ],
        rule: 'Deux personnes prennent la plus petite table libre. La grande reste pour huit.',
      },
      court: {
        tab: 'Padel',
        name: 'Padel du Lac',
        line: 'Quatre terrains, jour et nuit',
        title: 'Réservez un terrain',
        services: [
          { name: 'Terrain 1', duration: '90 min', price: '60 DT' },
          { name: 'Terrain 2', duration: '90 min', price: '60 DT' },
          { name: 'Terrain couvert', duration: '90 min', price: '80 DT' },
        ],
        rule: 'Un terrain se réserve seul. Personne de l’équipe n’a besoin d’être libre.',
      },
      clinic: {
        tab: 'Cabinet',
        name: 'Cabinet Les Oliviers',
        line: 'Soins dentaires pour toute la famille',
        title: 'Motif de la visite',
        services: [
          { name: 'Consultation', duration: '30 min', price: '50 DT' },
          { name: 'Détartrage', duration: '45 min', price: '80 DT' },
          { name: 'Contrôle enfant', duration: '20 min', price: '40 DT' },
        ],
        rule: 'Une pause suit chaque visite, pour que le patient suivant n’attende pas.',
      },
    },
  },
  steps: {
    badge: 'Comment ça marche',
    title: ['Quatre étapes.', 'La première, vous ne la faites qu’une fois.'],
    items: [
      { title: 'Ajoutez vos services.', text: 'Chacun avec sa durée, son prix et la personne qui s’en occupe.' },
      { title: 'Le client choisit son heure.', text: 'Il ne voit que les heures vraiment libres.' },
      { title: 'Vous dites oui ou non.', text: 'Ou laissez Bookie confirmer à votre place.' },
      { title: 'Tout le monde est prévenu.', text: 'Du premier e-mail au rappel de la veille.' },
    ],
    add: 'Ajouter',
    pick: 'Choisir une heure',
    when: 'Coupe, jeudi 14:00',
    withDora: 'Avec Dora',
    auto: 'Confirmer tout seul',
    notifications: 'Notifications',
    received: { title: 'Demande reçue', time: 'lun. 10:42' },
    accepted: { time: 'lun. 10:45', text: 'Dora vous attend' },
    reminder: { title: 'À demain', time: 'mer. 14:00', text: 'Coupe avec Dora, 14:00' },
  },
  features: {
    badge: 'Fonctions',
    title: ['L’agenda gère la journée.', 'Vous, vos clients.'],
    table: { time: 'Heure', customer: 'Client', service: 'Service', source: 'Origine', status: 'État' },
    sources: { door: 'Sur place', page: 'Votre page', phone: 'Téléphone' },
    bookings: { title: 'En ligne, au téléphone, à la porte.', text: 'Toutes les réservations arrivent dans le même agenda.' },
    nightDate: 'mercredi 17 mars',
    now: 'maintenant',
    nightRequests: ['Selim, coupe et barbe, samedi 9:00', 'Rim, couleur, jeudi 15:00'],
    night: { title: 'Ouvert pendant que vous dormez.', text: 'Votre page prend les demandes à minuit et pendant votre jour de repos.' },
    invite: 'Inviter',
    roles: { owner: 'Propriétaire', manager: 'Responsable', staff: 'Équipe' },
    access: { title: 'À chacun son accès.', text: 'Chaque personne voit ce dont elle a besoin.' },
    toHana: 'à Hana',
    sentAt: 'mer. 14:00',
    seeYou: 'À demain, Hana',
    march: 'mars',
    visit: 'Coupe avec Dora',
    visitTime: '14:00, 45 min',
    change: 'Changer l’heure',
    reminders: { title: 'Des rappels qui partent seuls.', text: 'Le client reçoit un e-mail la veille, avec de quoi changer d’heure.' },
    afternoon: 'Vendredi après-midi',
    closed: 'Fermé',
    closedDays: ['mer 17', 'jeu 18', 'ven 19', 'sam 20'],
    review: '2 réservations à revoir',
    view: 'Voir',
    plans: { title: 'Les plans changent, vous gardez la main.', text: 'Fermez un après-midi et voyez les réservations concernées. Rien n’est annulé à votre place.' },
    limits: [
      { name: 'Délai pour changer', value: '2 h à 7 jours' },
      { name: 'Réservation à l’avance', value: 'jusqu’à 365 jours' },
      { name: 'Pause après une visite', value: 'jusqu’à 4 h' },
      { name: 'Horaires de nuit', value: '18:00 à 02:00' },
    ],
  },
  trades: {
    badge: 'Métiers',
    title: ['Fait pour votre métier.', 'Chaque métier a ses règles. Bookie les suit.'],
    previous: 'Photos précédentes',
    next: 'Photos suivantes',
    items: {
      hair: { title: 'Salons de coiffure.', text: 'La cliente choisit sa coiffeuse, ou la première libre.', alt: 'Une coiffeuse boucle les cheveux d’une cliente' },
      restaurant: { title: 'Restaurants.', text: 'Deux personnes prennent la plus petite table libre.', alt: 'Un serveur note une commande' },
      barber: { title: 'Barbiers.', text: 'Coupe, barbe ou les deux, chacune avec sa durée.', alt: 'Un barbier coupe les cheveux d’un client aux ciseaux' },
      clinic: { title: 'Cabinets.', text: 'Une pause suit chaque visite, personne n’attend.', alt: 'Un dentiste et son assistante soignent un patient' },
      spa: { title: 'Spas.', text: 'Le soin se réserve quand la cabine et la personne sont libres.', alt: 'Des mains massent un avant-bras' },
      padel: { title: 'Terrains de sport.', text: 'Le terrain se réserve seul, de jour comme de nuit.', alt: 'Une joueuse sert sur un terrain bleu' },
      nails: { title: 'Ongles.', text: 'Chaque pose a sa durée et son prix.', alt: 'Une main aux ongles roses vernis' },
    },
  },
  pricing: {
    badge: 'Tarifs',
    title: ['Un prix clair, en dinars.', 'Vos clients réservent gratuitement.'],
    month: 'par mois',
    standard: {
      name: 'Standard',
      text: 'Pour lancer vos réservations en ligne.',
      price: '79 DT',
      action: 'Choisir Standard',
      items: ['Une entreprise', 'Page de réservation à vos couleurs', 'Agenda de l’équipe', 'E-mails et rappels automatiques'],
    },
    pro: {
      name: 'Pro',
      text: 'Pour les équipes qui grandissent.',
      price: '139 DT',
      action: 'Choisir Pro',
      items: ['Tout ce qui est dans Standard'],
      /**
       * Benefits to decide, shown as empty places.
       */
      missing: ['[Avantage Pro 1 à définir]', '[Avantage Pro 2 à définir]'],
    },
    enterprise: {
      name: 'Entreprise',
      text: 'Pour plusieurs adresses ou franchises.',
      price: 'À discuter',
      action: 'Nous écrire',
      items: ['Tout ce qui est dans Pro', 'Nombre d’entreprises illimité', 'Un tarif adapté à votre activité'],
    },
  },
  questions: {
    badge: 'Aide',
    title: ['Les questions', 'qu’on nous pose d’abord.'],
    items: [
      { question: 'Les clients paient-ils en ligne\u00a0?', answer: 'Pas encore. Ils voient le prix au moment de réserver et paient chez vous.' },
      { question: 'Les clients ont-ils besoin d’un compte\u00a0?', answer: 'Seulement pour réserver. Tout le monde peut voir vos services et vos heures libres. Un seul compte sert dans toutes les entreprises sur Bookie.' },
      { question: 'Dois-je approuver chaque réservation\u00a0?', answer: 'Non. Bookie peut les confirmer seul. Si vous préférez approuver, l’heure reste bloquée jusqu’à votre réponse.' },
      { question: 'Et les appels et les clients de passage\u00a0?', answer: 'Votre équipe réserve pour eux avec un nom, et un numéro s’ils en donnent un.' },
      { question: 'Un client peut-il remplir mon agenda\u00a0?', answer: 'Un client peut avoir cinq réservations à venir chez vous. Vous pouvez changer ce nombre ou bloquer quelqu’un.' },
      { question: 'Puis-je gérer plusieurs entreprises\u00a0?', answer: 'Un nouveau compte en a une. L’offre Entreprise n’a pas de limite.' },
    ],
  },
  closing: {
    badge: 'À vous de jouer',
    title: ['Votre première réservation.', 'Peut-être dès demain.'],
    text: '79 DT par mois. Vos clients, eux, réservent gratuitement.',
    weekday: 'Vendredi',
    month: 'mars',
    when: 'Demain à 10:00',
    confirmed: 'Confirmée',
    from: 'A réservé depuis votre page',
    service: 'Couleur, 2 h',
  },
  footer: {
    label: 'Pied de page',
    top: 'Bookie, retour en haut',
    text: 'Vos clients choisissent une heure libre. Vous n’avez plus qu’à dire oui.',
    product: 'Produit',
    trades: 'Métiers',
    tradeLinks: { salon: 'Salons de coiffure', restaurant: 'Restaurants', clinic: 'Cabinets', court: 'Terrains de sport' },
    help: 'Aide et compte',
    contact: 'Nous écrire',
    rights: '© 2026 Bookie',
    privacy: 'Confidentialité',
    terms: 'Conditions',
    language: 'Langue',
  },

  //#endregion
}
