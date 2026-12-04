/**
 * Glossary words added with the lessons of this part of the course
 * (merged into `GLOSSARY` in `../glossary.ts`; the same shape).
 */
import type { GlossaryTerm } from "../glossary";

export const TERMS = {
  // Chapter 8: speed and space.
  "speed-limit": {
    term: "Speed limit",
    short: "The most the law allows on a road. A ceiling, not a target.",
    more: "Your speed must also suit the road, the weather and the people about, so you are often well under it.",
    art: { sign: "speed-limit" },
    source: "Traffic Act, s. 42",
  },
  "trading-centre": {
    term: "Trading centre",
    short:
      "A roadside centre of shops, kiosks and a stage. For the speed limit it is a town: 50 km/h.",
    more: "There may be no sign at all. Kiosks, a stage and people about tell you that you are in one.",
    source: "Traffic Act, s. 42(3)",
  },
  "dual-carriageway": {
    term: "Dual carriageway",
    short:
      "A road with a central reserve between the two directions of traffic.",
    more: "A car may do 110 km/h on one, and 100 on a road with one lane each way. Keep to the left lane unless you are overtaking.",
    source: "Speed Limits Rules",
  },
  psv: {
    term: "PSV",
    short:
      "Public service vehicle: one that carries paying passengers, such as a matatu or a bus.",
    more: "On the open road a PSV may do at most 80 km/h; in town, 50 like everyone else.",
    source: "Speed Limits Rules",
  },
  "braking-distance": {
    term: "Braking distance",
    short:
      "How far the car goes from the moment the brakes start working until it stops.",
    more: "Twice as fast needs four times the braking distance. A wet road, worn tyres, poor brakes or a heavy load make it longer.",
  },
  "four-second-rule": {
    term: "Four-second rule",
    short:
      "Keep about four seconds behind the vehicle in front, counted from a landmark.",
    more: "As its back passes a sign or a bridge, count one thousand and one to one thousand and four. Reach the landmark first and you are too close. In rain or fog, never less.",
  },
  landmark: {
    term: "Landmark",
    short:
      "Something beside the road that does not move, such as a sign, a post or a bridge.",
    more: "You count your following gap from one.",
  },
  "space-envelope": {
    term: "Space envelope",
    short:
      "The space you keep all round your car: ahead, behind and to each side.",
    more: "Your speed keeps the space ahead, your signals the space behind, and your place in the lane the space to the sides.",
  },

  // Chapter 9: you, the driver.
  fatigue: {
    term: "Fatigue",
    short:
      "Tiredness at the wheel. It slows your reactions and can shut your eyes without warning.",
    more: "Open windows, music and coffee hide it for a few minutes. Only sleep and rest take it away.",
  },
  "carbon-monoxide": {
    term: "Carbon monoxide",
    short: "A gas in exhaust fumes with no smell. It can kill.",
    more: "A leaking exhaust can let it into the car. Drowsy after a good sleep? Stop and get out into fresh air.",
  },
  distraction: {
    term: "Distraction",
    short:
      "Anything that slows your answer to an emergency: a phone, the radio dial, food, a map.",
    more: "It takes your eyes, a hand or your mind off the road. Set things up before you move.",
  },
  breathalyser: {
    term: "Breathalyser",
    short:
      "The device a police officer asks you to blow into, to measure the alcohol in your breath.",
    more: "Refusing to take the test is an offence, even if you are sober.",
    source: "Drink-Driving Rules, r. 7",
  },
  "alcohol-limit": {
    term: "Alcohol limit",
    short:
      "Most drivers: 35 µg of alcohol in 100 ml of breath. Matatu, bus, commercial and school-transport drivers: none.",
    more: "Feeling fine proves nothing: alcohol makes you feel you drive better than ever.",
    source: "Drink-Driving Rules 2026",
  },
  "drowsy-medicine": {
    term: "Drowsy medicine",
    short:
      "Medicine whose packet warns it may cause drowsiness. Don't take it if you mean to drive.",
    more: "Ask the chemist for a kind that does not cause drowsiness.",
  },
  "seat-belt": {
    term: "Seat belt",
    short:
      "Everyone in a seat fitted with a belt wears it: front or back, any vehicle, any trip.",
    more: "The strap goes over the shoulder, never behind the back. The fine for not wearing one is KSh 500.",
    source: "Traffic Rules, r. 22A",
  },
  "booster-seat": {
    term: "Booster seat",
    short:
      "A seat that lifts a child so the adult belt crosses the shoulder, not the neck.",
    more: "Advised for children under 12. Kenya has no child-seat law, but the belt must still fit.",
  },
  "road-rage": {
    term: "Road rage",
    short: "Anger at another road user that turns into driving to punish him.",
    more: "Closing up, braking in front of him or chasing him all make the road more dangerous for you.",
  },
  retaliate: {
    term: "Retaliate",
    short:
      "To hit back: here, to answer another driver with your car or your horn.",
    more: "Don't. Ease off, give him room and let him go.",
  },
  courtesy: {
    term: "Courtesy",
    short: "Patience, a positive attitude and polite words on the road.",
    more: "It keeps everyone calmer and safer, you first.",
  },

  // Chapter 10: bad conditions.
  "full-beam": {
    term: "Full beam",
    short:
      "Headlights at their highest and brightest, for a dark road with nobody to dazzle.",
    more: "Dip within 150 m of a car coming towards you, and within 60 m of one you follow.",
  },
  "overdriving-lights": {
    term: "Overdriving your lights",
    short:
      "Going so fast that you need more road to stop than your headlights show.",
    more: "Anything just past the lights is reached before you can stop. Slow down until your stop fits inside them.",
  },
  tread: {
    term: "Tread",
    short:
      "The grooves round a tyre. They push water out from under it so it grips.",
    more: "Worn tread clears less water: the tyre grips less and floats sooner.",
  },
  "fog-lights": {
    term: "Fog lights",
    short: "Extra lamps, set low, that light the road under the fog.",
    more: "Use them, or low beam, in fog. Full beam only lights up the fog itself.",
  },
  murram: {
    term: "Murram",
    short: "An earth road: dusty when dry, slippery mud when wet.",
    more: "Dust films your headlights and mud can trap your wheels. Clean the lights on a long trip.",
  },
  skid: {
    term: "Skid",
    short: "A tyre sliding because it was asked for more grip than it has.",
    more: "Braking, steering and speed share one grip budget, and a wet road gives about half of it.",
    art: { sign: "slippery-road" },
  },
  "locked-wheel": {
    term: "Locked wheel",
    short:
      "A wheel that has stopped turning under hard braking. It slides, and cannot steer.",
    more: "Let the brake off a little and it turns again, and can steer.",
  },
  abs: {
    term: "ABS",
    short:
      "Anti-lock brakes: they keep each wheel turning under hard braking, so you can still steer.",
    more: "The pedal shudders when ABS works. Press hard, hold it and steer: don't pump.",
  },
  "threshold-braking": {
    term: "Threshold braking",
    short:
      "Firm, steady braking just short of locking the wheels, with your heel on the floor.",
    more: "The way to brake hard in a car without ABS. If the wheels lock, ease off a little, then press again.",
  },
  "push-pull": {
    term: "Push-pull steering",
    short:
      "Steering by shuffling your hands round the wheel so they never cross.",
    more: "With your arms uncrossed you can keep correcting either way.",
  },
  blowout: {
    term: "Blowout",
    short: "A tyre bursting suddenly while you drive.",
    more: "Grip the wheel, don't brake hard, and let the car slow down by itself.",
  },
  "drive-wheels": {
    term: "Drive wheels",
    short: "The wheels the engine turns.",
    more: "Stuck in mud, put mats, gravel or branches under these.",
  },
} as const satisfies Record<string, GlossaryTerm>;
