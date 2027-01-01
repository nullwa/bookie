import type { Dictionary } from '@/i18n'

/**
 * The texts in English.
 */
export const en: Dictionary = {
  meta: {
    title: 'Bookie',
    description: 'Booking software for salons, clinics, restaurants and courts. Customers take your free hours. You just say yes.',
  },
  problem: { missing: 'This page doesn’t exist', home: 'Back to the home page' },

  //#region Example salon

  comma: ', ',
  people: { dora: 'Dora', hana: 'Hana', leila: 'Leila', salma: 'Salma' },
  days: { mon: 'Mon', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
  thursday: 'Thursday 18 March',
  words: {
    with: 'With',
    price: 'Price',
    service: 'Service',
    services: 'Services',
    time: 'Time',
    break: 'Break',
    free: 'Free',
    day: 'Day',
    week: 'Week',
    approve: 'Approve',
    booked: 'You’re booked',
  },

  //#endregion

  //#region Navigation

  nav: {
    label: 'Main',
    home: 'Bookie, home',
    menu: 'Menu',
    try: 'Try it',
    page: 'Your page',
    features: 'Features',
    pricing: 'Pricing',
    questions: 'Questions',
    signIn: 'Sign in',
    start: 'Get started',
  },
  actions: { signUp: 'Create my account', try: 'Try a booking' },

  //#endregion

  //#region Sections

  hero: {
    title: { first: ['Fully', 'booked.'], second: ['Perfectly', 'calm.'] },
  },
  beforeAfter: {
    badge: 'Before and after',
    title: ['Booking took ten messages.', 'Now it takes one link.'],
    before: { title: 'Before.', text: 'Messages come in while your hands are busy.' },
    after: { title: 'With Bookie.', text: 'Your page shows your free hours, day and night.' },
    calm: { title: 'No more interruptions.', text: 'Requests wait in Bookie. You answer between two customers.' },
    single: { title: 'One hour, one customer.', text: 'Two people ask in the same second? Only one gets the hour.' },
    reminder: { title: 'Your customers don’t forget.', text: 'A reminder email goes out by itself, 24 hours before each visit.' },
  },
  try: {
    badge: 'Try it',
    title: ['Go on, book a haircut.', 'First your customer’s phone, then your desk.'],
    open: 'Open until 19:00',
    ask: 'Request {time}',
    again: 'Start again',
    sent: 'Request sent',
    yourDay: 'Your day',
    who: 'Dora, Thursday 18 March',
    waiting: 'Hana, waiting',
    empty: { title: 'No requests', text: 'Book on the phone and the request arrives here.' },
    held: 'The time is held until you answer.',
    done: { title: 'It’s in the calendar', text: 'Hana has been told. Nobody else can take the hour.' },
    note: 'It’s an example salon: nothing is really booked.',
  },
  page: {
    badge: 'Your page',
    title: ['A booking page that looks like you.', 'Your name, your photo, your colours, your services.'],
    layout: 'Layout',
    layouts: { classic: 'Classic', side: 'Side', reversed: 'Reversed', stacked: 'Stacked' },
    customise: 'Customise',
    trade: 'Trade',
    colour: 'Colour',
    colours: { purple: 'Purple', earth: 'Earth', green: 'Green', blue: 'Blue', black: 'Black' },
    nameStyle: 'Name style',
    fonts: { elegant: 'Elegant', modern: 'Modern' },
    corners: 'Corners',
    cornerNames: { square: 'Square', soft: 'Soft', round: 'Round' },
    details: 'Details',
    lists: { list: 'List', cards: 'Cards' },
    cover: 'Cover',
    covers: { colour: 'Colour', photo: 'Photo' },
    position: 'Name position',
    positions: { start: 'Left', centre: 'Centred' },
    show: 'Show',
    shown: { logo: 'Logo', line: 'Welcome line', durations: 'Durations', prices: 'Prices' },
    book: 'Book',
    trades: {
      salon: {
        tab: 'Salon',
        name: 'Salon Yasmine',
        line: 'Hair, care and nails',
        title: 'Choose a service',
        services: [
          { name: 'Haircut', duration: '45 min', price: '35 DT' },
          { name: 'Blow-dry', duration: '30 min', price: '20 DT' },
          { name: 'Colour', duration: '120 min', price: '140 DT' },
        ],
        rule: 'Customers choose who they want, or take whoever is free.',
      },
      restaurant: {
        tab: 'Restaurant',
        name: 'Dar Lella',
        line: 'Seasonal Tunisian cooking',
        title: 'How many of you?',
        services: [
          { name: 'Table for 2', duration: '1 h 30', price: 'Free' },
          { name: 'Table for 4', duration: '2 h', price: 'Free' },
          { name: 'Large table, 8 people', duration: '2 h 30', price: 'Free' },
        ],
        rule: 'Two people get the smallest free table. The big one stays for eight.',
      },
      court: {
        tab: 'Padel',
        name: 'Padel du Lac',
        line: 'Four courts, day and night',
        title: 'Book a court',
        services: [
          { name: 'Court 1', duration: '90 min', price: '60 DT' },
          { name: 'Court 2', duration: '90 min', price: '60 DT' },
          { name: 'Indoor court', duration: '90 min', price: '80 DT' },
        ],
        rule: 'A court is booked on its own. Nobody on the team has to be free.',
      },
      clinic: {
        tab: 'Clinic',
        name: 'Les Oliviers Clinic',
        line: 'Dental care for the whole family',
        title: 'Reason for your visit',
        services: [
          { name: 'Consultation', duration: '30 min', price: '50 DT' },
          { name: 'Cleaning', duration: '45 min', price: '80 DT' },
          { name: 'Child check-up', duration: '20 min', price: '40 DT' },
        ],
        rule: 'A break follows each visit, so the next patient doesn’t wait.',
      },
    },
  },
  steps: {
    badge: 'How it works',
    title: ['Four steps.', 'You do the first one only once.'],
    items: [
      { title: 'Add your services.', text: 'Each with its length, its price and who does it.' },
      { title: 'The customer picks a time.', text: 'They only see hours that are really free.' },
      { title: 'You say yes or no.', text: 'Or let Bookie confirm for you.' },
      { title: 'Everyone is told.', text: 'From the first email to the reminder the day before.' },
    ],
  },
  features: {
    badge: 'Features',
    title: ['The calendar takes care of the day.', 'You take care of the people.'],
    bookings: { title: 'Online, by phone, at the door.', text: 'Every booking lands in the same calendar.' },
    night: { title: 'Open while you sleep.', text: 'Your page takes requests at midnight and on your day off.' },
    access: { title: 'Each to their own.', text: 'Everyone sees what they need.' },
    reminders: { title: 'Reminders that send themselves.', text: 'The customer gets an email the day before, with a way to change the time.' },
    plans: { title: 'Plans change, you stay in charge.', text: 'Close an afternoon and see which bookings it touches. Nothing is cancelled for you.' },
    limits: [
      { name: 'Notice to change', value: '2 h to 7 days' },
      { name: 'Booking ahead', value: 'up to 365 days' },
      { name: 'Break after a visit', value: 'up to 4 h' },
      { name: 'Night hours', value: '18:00 to 02:00' },
    ],
  },
  trades: {
    badge: 'Trades',
    title: ['Made for your trade.', 'Every trade has its rules. Bookie follows them.'],
    previous: 'Previous photos',
    next: 'Next photos',
    items: {
      hair: { title: 'Hair salons.', text: 'Customers pick their hairdresser, or whoever is free.', alt: 'A hairdresser curling a customer’s hair' },
      restaurant: { title: 'Restaurants.', text: 'Two people get the smallest free table.', alt: 'A waiter writing down an order' },
      barber: { title: 'Barbers.', text: 'Haircut, beard or both, each with its own length.', alt: 'A barber cutting a man’s hair with scissors' },
      clinic: { title: 'Clinics.', text: 'A break follows each visit, so nobody waits.', alt: 'A dentist and an assistant treating a patient' },
      spa: { title: 'Spas.', text: 'A treatment is offered when the room and the person are free.', alt: 'Hands massaging a forearm' },
      padel: { title: 'Sports courts.', text: 'A court is booked on its own, day or night.', alt: 'A player serving on a blue court' },
      nails: { title: 'Nails.', text: 'Each set has its own length and price.', alt: 'A hand with polished pink nails' },
    },
  },
  pricing: {
    badge: 'Pricing',
    title: ['A clear price, in dinars.', 'Your customers book for free.'],
    month: 'per month',
    standard: {
      name: 'Standard',
      text: 'To start taking bookings online.',
      price: '79 DT',
      action: 'Choose Standard',
      items: ['One business', 'Booking page in your colours', 'Team calendar', 'Automatic emails and reminders'],
    },
    pro: {
      name: 'Pro',
      text: 'For growing teams.',
      price: '139 DT',
      action: 'Choose Pro',
      items: ['Everything in Standard'],
      missing: ['[Pro benefit 1 to define]', '[Pro benefit 2 to define]'],
    },
    enterprise: {
      name: 'Enterprise',
      text: 'For several locations or franchises.',
      price: 'Let’s talk',
      action: 'Write to us',
      items: ['Everything in Pro', 'Unlimited businesses', 'A price that fits your business'],
    },
  },
  questions: {
    badge: 'Help',
    title: ['Questions', 'owners ask first.'],
    items: [
      { question: 'Do customers pay online?', answer: 'Not yet. They see the price when they book, and pay at your business.' },
      { question: 'Do customers need an account?', answer: 'Only to book. Anyone can look at your services and free times. One account works at every business on Bookie.' },
      { question: 'Do I have to approve every booking?', answer: 'No. Bookie can confirm them by itself. If you prefer to approve, the time is held until you answer.' },
      { question: 'What about calls and walk-ins?', answer: 'Your team books for them with a name, and a phone number if they give one.' },
      { question: 'Can one customer fill my calendar?', answer: 'A customer can have five bookings to come with you. You can change that number, or block someone.' },
      { question: 'Can I run several businesses?', answer: 'A new account has one. The Enterprise plan has no limit.' },
    ],
  },
  closing: {
    badge: 'Your turn',
    title: ['Your first booking.', 'Maybe as soon as tomorrow.'],
    text: '79 DT a month. Your clients book for free.',
  },
  footer: {
    label: 'Footer',
    top: 'Bookie, back to top',
    text: 'Customers take your free hours. You just say yes.',
    product: 'Product',
    trades: 'Trades',
    tradeLinks: { salon: 'Hair salons', restaurant: 'Restaurants', clinic: 'Clinics', court: 'Sports courts' },
    help: 'Help and account',
    contact: 'Write to us',
    rights: '© 2026 Bookie',
    privacy: 'Privacy',
    terms: 'Terms',
    language: 'Language',
  },

  //#endregion
}
