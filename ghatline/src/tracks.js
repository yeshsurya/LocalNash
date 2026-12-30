// Shape, weather and scenery for each road. Radii in metres, grades as rise over run.
export const TRACKS = {
  coast: {
    name: 'Coast Road', blurb: 'Palms, fishing villages and evening sun. Long, fast bends.',
    width: 10, radius: [260, 620], bend: [140, 360], straight: [80, 320], maxHeading: 0.85, grade: 0.025, base: 9,
    traffic: 1, wet: 0, big: true, seed: 11,
  },
  ghat: {
    name: 'Monsoon Ghat', blurb: 'Tight bends, sheer drops and heavy rain. Grip is 20% lower.',
    width: 10, radius: [58, 150], bend: [70, 150], straight: [30, 130], maxHeading: 1.05, grade: 0.055, base: 160,
    traffic: 0.85, wet: 1, big: true, seed: 23,
  },
  desert: {
    name: 'Desert Line', blurb: 'Dunes, haze and long straights. Crests hide oncoming trucks.',
    width: 10, radius: [420, 1100], bend: [160, 380], straight: [260, 760], maxHeading: 0.7, grade: 0.075, base: 30, crest: true,
    traffic: 1, wet: 0, big: true, seed: 37,
  },
  city: {
    name: 'City Bypass', blurb: 'Flyovers and neon after dark, with the heaviest traffic.',
    width: 10, radius: [180, 420], bend: [90, 240], straight: [120, 360], maxHeading: 0.75, grade: 0.03, base: 12,
    traffic: 1.5, wet: 0, big: true, night: true, seed: 53,
  },
  pass: {
    name: 'High Pass', blurb: 'Snow walls and prayer flags. The road narrows to 7 metres.',
    width: 10, narrow: 7, radius: [80, 220], bend: [80, 190], straight: [50, 200], maxHeading: 0.95, grade: 0.05, base: 420,
    traffic: 0.7, wet: 0, big: false, seed: 71,
  },
};
export const TRACK_IDS = Object.keys(TRACKS);
