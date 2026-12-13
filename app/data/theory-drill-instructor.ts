/**
 * The instructor's words for each drill question (owner 2026-12-13): the
 * drill should feel like being drilled by your driving-school instructor in
 * Kenya, not like a machine reading the screen. Several Kenyan instructors,
 * men and women, one per question; the questions and answers stay in
 * English, and so are the lines between them (`BANTER`).
 *
 * `ask` is the question as an instructor asks it across the car or the
 * classroom: the same question as the written `q`, no new facts, no hint
 * at the answer; a picture or sound shown with it is pointed at, never
 * named for what it means.
 *
 * `tell` is the answer as the instructor says it: exactly one sentence per
 * written answer point, in the same order, and nothing else. The app finds
 * where each point starts by the pauses between sentences, so an opener, a
 * closing remark or a point split in two would put the marks out of step.
 * Numbers are written as words, the way they are said.
 *
 * Every id in `ALL_DRILL_QUESTIONS` has an entry here; a new question gets
 * one in the same change.
 */

export type InstructorLines = { ask: string; tell: string };

export const INSTRUCTOR: Record<string, InstructorLines> = {
  // ---- sample -------------------------------------------------------------
  "pdl-age": {
    ask: "Tell me, how old must you be to get a provisional driving licence for a car?",
    tell: "You must be eighteen years old.",
  },
  "pdl-valid": {
    ask: "Your provisional licence. How long is it valid for?",
    tell: "It's valid for three months.",
  },
  "l-plates": {
    ask: "Your L plates. Where do they go, and from how far must people see them?",
    tell: "At the front and at the rear. They must be seen from at least twenty metres.",
  },
  "town-speed": {
    ask: "You're driving in town, and no lower limit is set. What's the speed limit?",
    tell: "Fifty kilometres an hour.",
  },
  "horn-never": {
    ask: "Your horn. Where must you never use it?",
    tell: "Near hospitals and schools. Where you see a No Hooting sign. When you're standing still, unless it's to avoid danger. Never in anger. And never to frighten animals.",
  },
  ambulance: {
    ask: "You hear that siren behind you. What must you do?",
    tell: "You give way at once. Pull to the left, and stop if you need to, until it has passed.",
  },
  "sign-shapes": {
    ask: "On a road sign, what does a triangle tell you? A circle? A rectangle?",
    tell: "A triangle warns you. A circle gives you an order. A rectangle gives you information.",
  },
  "signal-types": {
    ask: "Traffic signals come in two types. Which two?",
    tell: "Hand signals. And light signals.",
  },
  "stop-sign": {
    ask: "A Stop sign. What does it look like?",
    tell: "It's a red octagon, with eight sides. And the letters are white.",
  },
  "yellow-kerb": {
    ask: "A yellow kerb. What does it mean?",
    tell: "No stopping, no waiting, no parking. Except to obey traffic, to let people on or off, or to load.",
  },
  msm: {
    ask: "M, S, M. What does it stand for?",
    tell: "M is Mirror. S is Signal. M is Manoeuvre.",
  },
  "stopping-distance": {
    ask: "Stopping distance. What is it?",
    tell: "It's your thinking distance plus your braking distance.",
  },
  "seat-belt": {
    ask: "Who has to wear a seat belt?",
    tell: "Every single person in the car. However short the trip is.",
  },
  tired: {
    ask: "You're on Thika Road and you start to feel tired. What should you do?",
    tell: "Stop at a safe place. Rest before you drive on.",
  },
  alcohol: {
    ask: "Give me two effects of alcohol on a driver.",
    tell: "Your reactions get slower. And it gives you false confidence.",
  },
  triangles: {
    ask: "Your car breaks down on the road. Where do the reflective triangles go?",
    tell: "At least fifty metres ahead of the car. And at least fifty metres behind it.",
  },
  "brake-failure": {
    ask: "Your brakes fail. What now?",
    tell: "Pump the brake pedal. Then use the handbrake, gently but firmly.",
  },
  "roundabout-way": {
    ask: "On a roundabout, which way do you go round?",
    tell: "Clockwise, keeping to the left.",
  },
  "roundabout-parts": {
    ask: "The roundabout has three parts. Name them.",
    tell: "The traffic island. The innermost lane, lane four. The space: lanes one, two and three.",
  },
  "roundabout-donts": {
    ask: "There are five things you must not do on the roundabout. Name them.",
    tell: "No stopping. No changing lanes. No parking. No overtaking. And no waiting.",
  },
  "route-rules": {
    ask: "On the Model Town Board, what are the three route rules?",
    tell: "Use the shortest correct route, without parking. Use the longest correct route if you need to. Parking is only your last option.",
  },
  "parking-kinds": {
    ask: "The Model Town Board has two kinds of parking. What are they?",
    tell: "Angle parking, which we also call controlled parking. Flush parking, also called parallel or uncontrolled parking.",
  },

  // ---- licence --------------------------------------------------------------
  documents: {
    ask: "Before you drive off, which documents must you have with you?",
    tell: "Your driving licence, or your provisional licence. And the certificate of insurance, on the car.",
  },
  "learner-rules": {
    ask: "As a learner, there are conditions on every drive you make. Name them.",
    tell: "A driver licensed for that class sits beside you. L plates at the front and the rear. And no passengers for hire.",
  },
  "pdl-book-test": {
    ask: "You've got your provisional licence. How long must you hold it before you book the test?",
    tell: "Twenty-one days.",
  },
  interim: {
    ask: "Say you pass the test. What licence do you get, and for how long?",
    tell: "You get an interim driving licence. It's valid for six months.",
  },
  "b1-b2": {
    ask: "B one and B two licences. What's the difference?",
    tell: "B one is for automatic cars only. B two is for manual or automatic cars.",
  },
  eyesight: {
    ask: "To get a licence, from how far must you be able to read a number plate?",
    tell: "Twenty-five metres. With your glasses on, if you wear them.",
  },
  "test-parts": {
    ask: "The driving test. What does it check?",
    tell: "The rules of the road. Road signs and signals. The Highway Code. And then a practical drive.",
  },

  // ---- rules ----------------------------------------------------------------
  "keep-left": {
    ask: "Tell me the rule of the road.",
    tell: "Keep left. You leave the left only to overtake, then you come back.",
  },
  "overtake-side": {
    ask: "Which side do you overtake on?",
    tell: "On the right of the vehicle you're passing.",
  },
  "no-overtake": {
    ask: "Name me places where you must never overtake.",
    tell: "On a bend or a corner. Where roads cross or fork. Over the brow of a hill, or a hump bridge. Anywhere you can't see far enough ahead. Across a continuous centre line. Near a pedestrian crossing or a level crossing.",
  },
  "overtake-left": {
    ask: "So when may you overtake on the left?",
    tell: "When the vehicle ahead is turning right, and there's room. On a road marked into three or more lanes going your way.",
  },
  "being-overtaken": {
    ask: "Someone's overtaking you. What do you do?",
    tell: "Keep well to the left. Don't speed up. Let them pass.",
  },
  "how-overtake": {
    ask: "Talk me through overtaking.",
    tell: "Check your mirrors and your blind spot. Signal right. Go only when you have a clear view and room to get back. Pass, then move back to the left without cutting in.",
  },
  "speed-car": {
    ask: "You're in a car on the open road. What's the speed limit?",
    tell: "A hundred kilometres an hour on a single carriageway. A hundred and ten on a dual carriageway.",
  },
  "speed-psv": {
    ask: "A matatu, a bus or a lorry. What's the speed limit for them?",
    tell: "Eighty kilometres an hour.",
  },
  "speed-towing": {
    ask: "Any vehicle towing a trailer. What's its speed limit?",
    tell: "Sixty-five kilometres an hour.",
  },
  "give-way-list": {
    ask: "Who must you give way to? Name the vehicles and the people.",
    tell: "Police vehicles. Fire engines and ambulances with sirens or flashing lights. The presidential motorcade. And anyone a police officer or a marshal tells you to give way to.",
  },
  "officer-over-green": {
    ask: "Your light is green, but this officer signals you to stop. What do you do?",
    tell: "You stop, because the officer comes before the light.",
  },
  "horn-when": {
    ask: "You hear that horn. What is a driver allowed to use it for?",
    tell: "To warn others that you're there, while you're moving. To warn the driver ahead that you mean to pass.",
  },
  "dip-lights": {
    ask: "Your headlights. When must you dip them?",
    tell: "Within a hundred and fifty metres of a vehicle coming towards you. Within sixty metres of a vehicle you're following.",
  },
  "lights-on-time": {
    ask: "Your lights must be on between which times?",
    tell: "From six forty-five in the evening. Until six fifteen in the morning.",
  },
  "lights-by-day": {
    ask: "In the daytime, when do you use your headlights?",
    tell: "In fog, heavy rain, dust or smoke. Dipped, not on full beam.",
  },
  dazzle: {
    ask: "A driver coming towards you won't dip his lights. What do you do?",
    tell: "Look up, beyond and slightly to the left of his lights. Slow down. Give one flick of your lights to remind him.",
  },
  "no-stop": {
    ask: "Where must you not stop or park? Name the places.",
    tell: "On or near a pedestrian crossing. At or near a junction, a bend or the brow of a hill. At a bus stop. Beside a yellow kerb. By a school entrance. On a footpath. At hospital, police and fire entrances.",
  },
  "must-stop": {
    ask: "So, when must you stop?",
    tell: "At a Stop sign or a red light. When a police officer or a marshal signals you. When someone in charge of cattle signals you. When you're in a crash. When the lights flash at a level crossing.",
  },
  zebra: {
    ask: "Someone steps onto this zebra crossing. Who goes first?",
    tell: "The person on the crossing goes first. And you never overtake as you come up to it.",
  },
  "school-warden": {
    ask: "At a school, the warden holds up this sign. What do you do?",
    tell: "You stop. And you wait until the warden lets you go.",
  },
  "junction-look": {
    ask: "You're at a junction. Why do you look right first?",
    tell: "Because the nearest traffic comes from your right. Look right, then left, then right again.",
  },
  "turn-right": {
    ask: "Right turn at a junction. How do you do it?",
    tell: "Mirrors, then signal right. Move to the middle of the road. Wait for a safe gap. Turn round the centre point.",
  },
  "roundabout-give-way": {
    ask: "At a roundabout, who goes first?",
    tell: "Traffic already on it, coming from your right.",
  },
  "level-crossing": {
    ask: "You hear a train's horn at a level crossing like this one. What do you do?",
    tell: "Stop, and wait for the train. Never cross while the lights flash or the barrier is down. Never stop on the tracks. Cross only if the road beyond is clear.",
  },
  reversing: {
    ask: "So how far may you reverse?",
    tell: "Only as far as you need to. And never from a side road into a main road.",
  },
  "boda-rules": {
    ask: "A boda boda. How many passengers may it carry, and what must they wear?",
    tell: "One passenger only. A helmet and a reflective jacket, for both the rider and the passenger.",
  },
  "phone-law": {
    ask: "The car is moving. May you hold your phone?",
    tell: "No, you may not. The instant fine is two thousand shillings.",
  },

  // ---- signs ----------------------------------------------------------------
  "sign-classes": {
    ask: "Road signs come in groups. What are they?",
    tell: "Regulatory signs, which give orders. Warning signs. Information and direction signs. Plus traffic lights and road markings.",
  },
  "stop-or-give-way": {
    ask: "Look at these two, Stop and Give way. What's the difference?",
    tell: "At Stop, you always stop at the line, even on an empty road. At Give way, you slow down, and stop only if you need to.",
  },
  "red-ring-blue-circle": {
    ask: "A red ring and a blue circle, like these. What's the difference?",
    tell: "A red ring forbids something. A blue circle orders you to do something.",
  },
  "no-horn-sign": {
    ask: "This sign. What's it telling you?",
    tell: "Don't sound your horn here.",
  },
  "continuous-white": {
    ask: "One-way road, and this continuous white line runs between the lanes. What does it mean?",
    tell: "No changing lanes. And no overtaking.",
  },
  "yellow-centre": {
    ask: "Two-way road. Continuous and broken yellow lines, like these. What does each mean?",
    tell: "The continuous one stays on your right, and you never cross it. The broken one you may cross to overtake, if the road is clear.",
  },
  "double-line": {
    ask: "A continuous line runs beside a broken one. Who may cross it?",
    tell: "Only traffic on the broken side. And only when it's safe.",
  },
  "yellow-or-white": {
    ask: "What does a yellow line tell you that a white one doesn't?",
    tell: "Yellow divides traffic going opposite ways, or marks a no-stopping kerb. White marks everything else.",
  },
  "light-order": {
    ask: "Give me the order of the traffic lights.",
    tell: "Red. Red and amber. Green. Amber. Then red again.",
  },
  amber: {
    ask: "Look at this light. Amber alone. What does it mean?",
    tell: "Stop at the line. Unless you're so close when it comes on that you can't stop safely.",
  },
  "red-and-amber": {
    ask: "Now red and amber together, like this. What does it mean?",
    tell: "You still stop. Green comes next.",
  },
  "green-arrow": {
    ask: "You see a green arrow. What may you do?",
    tell: "Go only the way the arrow points. And only if it's clear.",
  },
  "lights-dead": {
    ask: "You get to a junction and the lights are all off, like this. What do you do?",
    tell: "Stop. Go only when you know the others have stopped.",
  },
  "officer-stop-front": {
    ask: "This officer is facing you and does this. What is he telling you?",
    tell: "Stop, that's traffic from the front.",
  },
  "officer-stop-behind": {
    ask: "This officer has his back to you and does this. What does it mean?",
    tell: "Stop, that's traffic from behind.",
  },
  "officer-stop-both": {
    ask: "Look how this officer holds his arms. What does it mean?",
    tell: "Stop, that's traffic from the front and from behind.",
  },
  "officer-come-on": {
    ask: "The officer waves like this. What does it mean?",
    tell: "Come on. Keep coming while he waves you on.",
  },
  "marshal-ready": {
    ask: "The marshal holds the Stop sign out on a slant, like this. What does it mean?",
    tell: "People are ready to cross. So be ready to stop.",
  },
  "marshal-all-stop": {
    ask: "Now the marshal holds the Stop sign up like this. What does it mean?",
    tell: "All vehicles must stop.",
  },
  "driver-slowing": {
    ask: "The driver in front puts his arm out like this. What's he telling you?",
    tell: "He's saying, I am slowing down.",
  },
  "driver-right": {
    ask: "The driver ahead holds his arm out like this. What's he telling you?",
    tell: "He's saying, I am turning right, or moving out to the right.",
  },
  "driver-left": {
    ask: "The driver ahead turns his arm in a circle, like this. What's he telling you?",
    tell: "He's saying, I am turning left, or moving in to the left.",
  },

  // ---- safety ---------------------------------------------------------------
  "must-not-drive": {
    ask: "So when must you not drive?",
    tell: "After drinking alcohol or taking drugs. When you're ill, or on medicine that makes you drowsy. When you're too tired. Without a licence for that vehicle.",
  },
  "drink-limit": {
    ask: "What's the alcohol limit for a driver?",
    tell: "Thirty-five micrograms in a hundred millilitres of breath. Zero for P S V, commercial and school-transport drivers.",
  },
  "refuse-test": {
    ask: "A police officer asks you to blow into a breathalyser. May you refuse?",
    tell: "No, refusing is an offence.",
  },
  "crash-causes": {
    ask: "What are the main causes of road crashes?",
    tell: "Human error, above all. Speeding and reckless driving. Drink, tiredness and distraction. Faults in the vehicle.",
  },
  "following-gap": {
    ask: "The car in front of you. How far behind it should you be?",
    tell: "Never nose to tail: leave room to stop. At least four seconds in rain or fog.",
  },
  defensive: {
    ask: "Defensive driving. What is it?",
    tell: "Driving with extra care where danger is likely. Going beyond the rules to avoid a crash.",
  },
  "night-sunglasses": {
    ask: "Driving at night. May you wear sunglasses?",
    tell: "No, not at night, and not when it's hard to see.",
  },

  // ---- control --------------------------------------------------------------
  "six-controls": {
    ask: "A car has six main controls. Name them, and tell me what each one does.",
    tell: "The steering wheel keeps or changes your direction. The gear lever changes gear. The foot brake slows you, and the handbrake holds you. The clutch is for changing gear. The accelerator gives you more speed. The mirrors show you what's behind.",
  },
  "mirrors-when": {
    ask: "Your mirrors. When do you use them?",
    tell: "Before moving off. Before you signal. Before turning, overtaking or changing lanes. Before slowing down or stopping.",
  },
  "wheel-grip": {
    ask: "Tell me how you hold the steering wheel.",
    tell: "Both hands, at nine and three, or ten to two. One hand off only to change gear or signal.",
  },
  "steering-donts": {
    ask: "Give me two things you must not do with the steering wheel.",
    tell: "Don't take a hand off, except to change gear or signal. Don't cross your hands: pull and push instead.",
  },
  "clutch-for": {
    ask: "The clutch. What's it for?",
    tell: "Changing gear in a manual car. You push it down as the car comes to rest, so it doesn't stall.",
  },
  coasting: {
    ask: "What's coasting, and why avoid it?",
    tell: "It's rolling with the clutch down, or in neutral. You have less control, and more brake wear. And it saves no fuel.",
  },
  "downhill-gear": {
    ask: "Going downhill, why do you use a low gear?",
    tell: "The engine helps you brake. It saves your brakes.",
  },
  bend: {
    ask: "So, how do you take a bend?",
    tell: "Slow down and change down before it. Don't brake in the bend. Accelerate gently as you come out of it.",
  },
  "moving-off": {
    ask: "In a manual car, give me the steps for moving off.",
    tell: "Check your mirrors. Signal. Select first gear. Raise the engine speed. Handbrake off. Clutch up to the biting point.",
  },
  "blind-spot": {
    ask: "When must you check your blind spot?",
    tell: "Before you change lanes or move off. When overtaking on a dual carriageway. When motorcycles or cyclists are close.",
  },

  // ---- emergencies ----------------------------------------------------------
  "crash-first": {
    ask: "There's been a crash ahead. What do you do first?",
    tell: "Make it safe: hazard lights on, and triangles at least fifty metres each way. Call nine nine nine, or one one two. Don't move the injured unless there's a fire. Stay until the police come.",
  },
  "report-crash": {
    ask: "You've had a crash. How soon must you report it to the police?",
    tell: "As soon as you reasonably can. Within twenty-four hours at the latest.",
  },
  "crash-details": {
    ask: "After a crash, what details must you give if asked?",
    tell: "Your name and address. The owner's name and address. The car's registration number.",
  },
  "emergency-number": {
    ask: "After a crash, what number do you call for help?",
    tell: "Nine nine nine, or one one two. The Red Cross is one one nine nine.",
  },
  "night-breakdown": {
    ask: "At night, your car breaks down on the highway. What do you do?",
    tell: "Pull off to the left, as far as you can. Hazard lights on. Triangles at least fifty metres ahead and behind.",
  },
  "level-stall": {
    ask: "Your car stalls right on a level crossing. What do you do?",
    tell: "Get everyone out and clear. Push the car off if you can. Get help.",
  },
  "dr-abc": {
    ask: "D R, A B C. What does it stand for?",
    tell: "D is Danger. R is Response. A is Airway. B is Breathing. C is Circulation.",
  },
  aquaplaning: {
    ask: "What is aquaplaning, and what do you do about it?",
    tell: "Your tyres ride on water instead of the road. Ease off the accelerator and the brakes until they grip.",
  },
  "tyre-burst": {
    ask: "You're driving and a tyre bursts. What do you do?",
    tell: "Hold the wheel firmly. Don't slam on the brakes. Slow down gradually and pull over. Hazard lights on.",
  },
  "lights-fail": {
    ask: "It's night and your headlights go out. What do you do?",
    tell: "Check the switch. If they stay off, keep left and stop safely off the road.",
  },

  // ---- board ----------------------------------------------------------------
  "board-features": {
    ask: "Here's the Model Town Board. Name its features.",
    tell: "The one-way road. The two-way road. The roundabout. The parking zones. The yellow kerb. The pedestrian crossing. The Stop sign. The Give way sign. The exit from the main road. The exit from the controlled parking zone. Road markings: arrows, reflectors and delta marks.",
  },
  "board-what": {
    ask: "So what is the Model Town Board?",
    tell: "It's a simple road network on a board. It stands for the roads of Kenya's big towns.",
  },
  "angle-parking": {
    ask: "Angle parking. Tell me the rules.",
    tell: "Small cars only. You park from the far end. Drive in forwards. Leave in reverse.",
  },
  "flush-parking": {
    ask: "Now flush parking. What are the rules?",
    tell: "Any vehicle except tractors and trailers. You park from the far end. Reverse in. Drive out forwards.",
  },
  "lane-codes": {
    ask: "Two one two four, and two one five. What do those codes mean?",
    tell: "They tell you how many ways out each lane has, counted from the kerb. On the four-lane road, two, one, two, four. On the three-lane road, two, one, five.",
  },
  "lane-numbers": {
    ask: "On the board, how are the lanes numbered?",
    tell: "From the outside in. Lane one is the one beside the kerb.",
  },
  "lane-4-options": {
    ask: "Four-lane road, lane four. Which ways out does it have?",
    tell: "Right, at ninety degrees. Back, at a hundred and eighty. Left, at two hundred and seventy. Straight on, at three hundred and sixty.",
  },
  "roundabout-approach": {
    ask: "How do you come up to the roundabout?",
    tell: "Choose your lane before you reach it. Mirrors, then signal. Give way to traffic already on it. Keep your lane, and leave in it.",
  },
  "roundabout-mistakes": {
    ask: "Common mistakes at the roundabout. What are they?",
    tell: "Coming in the wrong lane. Leaving in the wrong lane. Changing lanes on it. Misreading the traffic lights.",
  },
  "green-field": {
    ask: "The green field on the board. What is it, and may you drive on it?",
    tell: "It's land beside the road, guarded by the yellow kerb. You never drive on it.",
  },
  "central-reserve": {
    ask: "On the one-way roads, what divides the two sides, and what are its gaps for?",
    tell: "The central reserve. Its gaps are exits from the main road, or places to U-turn.",
  },

  // ---- words ----------------------------------------------------------------
  "highway-code": {
    ask: "So, what is the Highway Code?",
    tell: "It's NTSA's rules and advice for every road user. Breaking it is not itself an offence. But a court can use it.",
  },
  "act-or-code": {
    ask: "Kenya's rules of the road are in two documents. Which two?",
    tell: "The Traffic Act. And the Highway Code.",
  },
  road: {
    ask: "Define a road for me.",
    tell: "Any public road. Also any way, car park, footpath or bridle path that vehicles can use and the public can reach.",
  },
  "motor-vehicle": {
    ask: "What's a motor vehicle?",
    tell: "Any vehicle moved by a machine. Except one that runs on rails.",
  },
  "driver-means": {
    ask: "Who counts as a driver?",
    tell: "Anyone who drives, steers or controls a vehicle on a road. Also a person in charge of cattle on it.",
  },
  trailer: {
    ask: "A trailer. What is it?",
    tell: "A vehicle made to be pulled by a motor vehicle. But not a motorcycle's sidecar.",
  },
  carriageway: {
    ask: "What is a carriageway?",
    tell: "The part of the road set aside for vehicles.",
  },
  "blind-spot-means": {
    ask: "What's a blind spot?",
    tell: "It's the area round your vehicle that you can't see from your seat.",
  },
  "overtaking-means": {
    ask: "Overtaking. What does it mean?",
    tell: "Passing a vehicle going the same way as you.",
  },
  "pdl-means": {
    ask: "P D L. What does it stand for?",
    tell: "Provisional Driving Licence.",
  },

  // ---- car ------------------------------------------------------------------
  "trip-kit": {
    ask: "Long trip, say Nairobi to Mombasa. What do you carry in the car?",
    tell: "Two warning triangles. A first aid kit. A jack and a wheel spanner. A spare tyre, pumped up. A fire extinguisher. A tow rope and jump leads.",
  },
  "walk-round": {
    ask: "You walk round the outside of the car. What do you check?",
    tell: "Tyres. Lights and reflectors. Mirrors and wipers. Windows and body. Belts. Emergency kit and papers.",
  },
  "inside-checks": {
    ask: "Now from the driver's seat. Which checks do you make?",
    tell: "Brakes. Steering. Indicators. Gears. Oil, coolant and battery. Leaks.",
  },
  "temp-gauge": {
    ask: "The temperature needle is climbing into the red. What do you do?",
    tell: "Stop safely and switch off. Let the engine cool. Check the coolant and the fan belt, or get help.",
  },
  "tyre-pressure": {
    ask: "Why must your tyres be at the right pressure?",
    tell: "Too high or too low makes the car unstable. Both harm the tyre.",
  },
  "class-b-carry": {
    ask: "A Class B car. How many passengers may it carry, and what may it tow?",
    tell: "Not more than seven passengers. One light trailer, up to seven hundred and fifty kilograms.",
  },
};

/** When a line between questions is said. */
export type BanterMoment =
  | "first"
  | "next"
  | "hurry"
  | "time"
  | "reveal"
  | "right"
  | "wrong"
  | "streak"
  | "endGood"
  | "endOkay"
  | "endLow";

/**
 * The lines between questions, recorded in every instructor's voice. Plain
 * English, said in their Kenyan accents (owner, 2026-12-13: the Swahili
 * came out with a foreign sound, "Time imeisha" said "tee-me", so it is
 * left out). Short and thrown in, the way an instructor talks across the
 * car; each is recorded as the lead-in to (or a word after) the kind of
 * line it sits next to, so it matches it.
 */
export const BANTER: Record<BanterMoment, readonly string[]> = {
  first: [
    "Okay, let's start.",
    "Right, let's begin.",
    "Are you ready? Let's go.",
    "Okay, listen carefully.",
    "First one.",
  ],
  next: [
    "Okay, next one.",
    "Next.",
    "Now this one.",
    "Let's go on.",
    "Another one.",
    "Right, next.",
  ],
  hurry: [
    "Quickly!",
    "Quickly, quickly!",
    "Time is going.",
    "Come on, say it.",
    "Hurry up.",
  ],
  time: [
    "Time.",
    "Time is up.",
    "Okay, that's time.",
    "Stop there.",
    "Time's up.",
  ],
  reveal: [
    "Listen.",
    "Here it is.",
    "Okay, listen.",
    "The answer is this.",
    "Now, listen carefully.",
  ],
  right: [
    "Very good!",
    "Good.",
    "Correct!",
    "That's it!",
    "Correct, very good.",
    "Exactly.",
  ],
  wrong: [
    "No problem, we'll come back.",
    "Ah, no.",
    "Not quite. You'll get it.",
    "No, but you'll get it.",
    "Don't worry, we'll do it again.",
    "Remember that one.",
  ],
  streak: [
    "You're on fire!",
    "Now you're driving!",
    "You know your stuff!",
    "Keep going, keep going!",
    "Very sharp!",
  ],
  endGood: [
    "Very good work today.",
    "Well done! You're ready.",
    "Excellent. See you tomorrow.",
    "Very good. Keep it up.",
  ],
  endOkay: [
    "Not bad. Again tomorrow.",
    "Okay, you're getting there.",
    "Not bad. Practise a bit more.",
    "We'll go over the ones you missed.",
  ],
  endLow: [
    "Don't worry, we'll go again.",
    "It's just practice. Again tomorrow.",
    "Read a bit, then try again.",
    "Slowly by slowly, you'll get there.",
  ],
};
