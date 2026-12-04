/**
 * Glossary words added with the lessons of this part of the course
 * (merged into `GLOSSARY` in `../glossary.ts`; the same shape).
 */
import type { GlossaryTerm } from "../glossary";

export const TERMS = {
  // Chapter 11: your car.
  "walk-around": {
    term: "Walk-around",
    short:
      "Walking once round the car before a trip, in the same order every time, to find faults you cannot see from the seat.",
    more: "Do it again at the end of the trip, so any repair can be planned.",
  },
  "tyre-pressure": {
    term: "Tyre pressure",
    short: "How much air is pumped into a tyre.",
    more: "Too much is as harmful as too little: both make the car unstable. Check it again when the car is loaded.",
  },
  "full-lock": {
    term: "Full lock",
    short: "The steering wheel turned as far as it will go, one way.",
    more: "In the seat check, turn to full lock each way and watch the front wheels follow.",
  },
  "power-steering": {
    term: "Power steering",
    short: "The help the car gives you so the wheel turns lightly.",
    more: "If it fails, the steering goes heavy. So can a puncture: look at the tyres first.",
  },
  "preventive-maintenance": {
    term: "Preventive maintenance",
    short:
      "Checks, oiling, adjusting and new parts for worn ones, done before a fault shows.",
    more: "Each part has its own schedule. The maker's guide for your car says how often.",
  },
  "class-b": {
    term: "Class B",
    short:
      "The licence for light vehicles: up to 3,500 kg, seven passengers, and one trailer of up to 750 kg.",
    more: "It comes as B1 (automatic only), B2 (manual or automatic) and B3 (a taxi for a living, from 21).",
    source: "Driving Licences Rules 2020, Sch. 3",
  },
  "gross-weight": {
    term: "Gross vehicle weight",
    short: "The most a vehicle may weigh with its full load on board.",
    more: "Class B covers vehicles of up to 3,500 kg gross weight.",
  },
  "light-trailer": {
    term: "Light trailer",
    short: "A trailer of up to 750 kg: the one trailer Class B may tow.",
    more: "Towing one, your limit is 65 km/h on any road.",
    source: "Speed Limits Rules, Sch.",
  },
  "roof-rack": {
    term: "Roof rack",
    short: "A frame made for carrying luggage on a car's roof.",
    more: "Without one, put nothing on the roof: a load up there can shift or come off at speed.",
  },
  "laden-weight": {
    term: "Laden weight",
    short: "What a vehicle weighs with its load on board.",
    more: "A weight-limit sign counts this, not the empty weight. Over the figure, loaded, you may not pass it.",
    art: { sign: "no-entry-for-vehicles-exceeding-weight-shown" },
    source: "Traffic Signs Rules, Sch. P16",
  },

  // Chapter 12: at a crash.
  casualty: {
    term: "Casualty",
    short: "A person hurt in a crash.",
    more: "A helper who runs into traffic can become the next one. Make the scene safe first.",
  },
  "emergency-number": {
    term: "999 or 112",
    short: "Kenya's emergency numbers: police, fire brigade and ambulance.",
    more: "1199 is the Kenya Red Cross's own line. 911 is the American number: do not count on it here.",
  },
  operator: {
    term: "Operator",
    short: "The person who answers 999 or 112 and sends help.",
    more: "Tell them what happened and where first. They decide when the call ends.",
  },
  "call-landmark": {
    term: "Landmark",
    short:
      "A place anyone can find: a petrol station, a school, a named junction or stage.",
    more: "On a long highway, the road's name is not enough. A landmark and the nearest town pin down one spot.",
  },
  "dr-abc": {
    term: "DR ABC",
    short:
      "Danger, Response, Airway, Breathing: the order you check someone hurt.",
    more: "Then C: not breathing normally? Call 999 or 112 and start chest compressions.",
  },
  airway: {
    term: "Airway",
    short: "The way air passes from the mouth and nose to the lungs.",
    more: "In someone who does not answer, the tongue can fall back and block it. Tilt the head back and lift the chin.",
  },
  "chest-compressions": {
    term: "Chest compressions",
    short:
      "Pushing hard and fast on the centre of the chest when someone is not breathing normally.",
    more: "5 to 6 cm deep, 100 to 120 a minute: about two pushes a second. Your pushes are the heartbeat until help takes over.",
  },
  "rescue-breaths": {
    term: "Rescue breaths",
    short: "Breaths you blow into someone's mouth during CPR.",
    more: "Only if you are trained: 2 after every 30 pushes. Not trained? Just keep pushing.",
  },
  cpr: {
    term: "CPR",
    short:
      "Chest compressions, with rescue breaths if you are trained, for someone not breathing normally.",
    more: "It needs them on their back. Call 999 or 112 first, on speaker.",
  },
  "normal-breathing": {
    term: "Breathing normally",
    short: "Regular, easy breaths.",
    more: "Slow gasps now and then are not normal breathing: the heart has often stopped. Call and start CPR.",
  },
  "recovery-position": {
    term: "Recovery position",
    short:
      "On their side, head tilted back: for someone breathing normally who does not answer.",
    more: "The throat stays open, and if they are sick it drains out. Keep checking their breathing.",
  },
  clot: {
    term: "Clot",
    short: "Blood thickening in a wound to stop the bleeding.",
    more: "Firm pressure lets it form. Lifting the pad to look tears it away.",
  },
  shock: {
    term: "Shock",
    short:
      "The body short of blood: cold, pale, damp skin and a fast, weak pulse.",
    more: "It can come on late, even in someone who said they were fine. Lie them down, keep them warm, nothing to drink.",
  },
  pulse: {
    term: "Pulse",
    short: "The heartbeat you can feel at the wrist or the neck.",
    more: "In shock it goes fast and weak.",
  },
  cattle: {
    term: "Cattle, in the law",
    short: "In the Traffic Act, cattle includes goats and sheep.",
    more: "Hurt a person, a dog or cattle and you report it to the police within 24 hours.",
    source: "Traffic Act, s. 2",
  },

  // Chapter 13: licence and test.
  "traffic-act": {
    term: "Traffic Act",
    short:
      "The law Parliament passed for Kenya's roads: offences, penalties and fines.",
    more: "Rules made under it, such as the Traffic Signs Rules, are law too.",
  },
  "highway-code": {
    term: "Highway Code",
    short: "Advice for every road user on how a careful one behaves.",
    more: "Breaking it alone is no offence, but a court may rely on it to decide who was to blame.",
    source: "Traffic Act, s. 68(3)",
  },
  "road-in-law": {
    term: "Road, in the law",
    short:
      "Any place vehicles can travel that the public can use: car parks and footpaths too.",
    more: "A yard behind a locked gate is not one, because the public cannot get in.",
    source: "Traffic Act, s. 2",
  },
  pdl: {
    term: "PDL",
    short: "Provisional driving licence: a learner's licence.",
    more: "It lasts 3 months and can be renewed 3 months at a time. A licensed driver of that class sits beside you, and the car shows L plates.",
    source: "Traffic Act, s. 32; Traffic Rules, r. 12",
  },
  "l-plates": {
    term: "L plates",
    short:
      "Plates with a large L, front and rear, that show a learner is driving.",
    more: "Only a learner may drive showing them: take them off when someone licensed drives alone.",
    source: "Traffic Rules, r. 12",
  },
  "hire-or-reward": {
    term: "Hire or reward",
    short: "Carrying someone for pay of any kind.",
    more: "Money towards fuel counts. A learner may carry nobody for hire or reward.",
    source: "Traffic Rules, r. 12(1)(c)",
  },
  b1: {
    term: "B1",
    short: "A light vehicle licence for automatic cars only, from 18.",
    more: "Some old notes swap B1 and B2. B1 is the automatic-only one.",
    source: "Driving Licences Rules 2020, Sch. 3",
  },
  b2: {
    term: "B2",
    short: "A light vehicle licence for manual or automatic cars, from 18.",
    more: "Pass your test in a manual, and B2 is your class.",
    source: "Driving Licences Rules 2020, Sch. 3",
  },
  b3: {
    term: "B3",
    short:
      "The professional light vehicle licence: a taxi for a living, from 21.",
    source: "Driving Licences Rules 2020, Sch. 3",
  },
  "instant-fine": {
    term: "Instant fine",
    short:
      "A fine for a small offence, settled at the roadside without a day in court.",
    more: "You get a Notification of Traffic Offence: admit it and pay, or deny it and go to court.",
    source: "Minor Offences Rules",
  },
  "traffic-notice": {
    term: "Notification of Traffic Offence",
    short: "The notice police give you with an instant fine.",
    more: "It gives two choices: admit the offence and pay, or deny it and go to the traffic court named on it.",
    source: "Minor Offences Rules",
  },
  "hazardous-materials": {
    term: "Hazardous materials",
    short:
      "Loads that can burn, explode, eat through metal or poison: petrol, gas, acid, fireworks.",
    more: "They come in 9 classes. Carrying them needs a hazardous goods licence, special equipment and a vehicle made fit for them.",
  },
  "test-yard": {
    term: "The yard",
    short:
      "The closed ground at the test where the examiner watches your manoeuvres.",
    more: "Reversing, parking and the hill start. It comes after the questions and the board, and before the road.",
  },
  "interim-licence": {
    term: "Interim licence",
    short:
      "The licence you get when you pass: you may drive at once, for 6 months, while the smart licence is made.",
    source: "Driving Licences Rules 2020",
  },
} as const satisfies Record<string, GlossaryTerm>;
