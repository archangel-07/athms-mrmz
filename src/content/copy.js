// All the words on the site. Angelo's lines are verbatim.
// Lines marked [mine] were written for the build; swap any of them freely.

export const prologue = [
  'Early 2024, at night. A crowded room in my dorm building, and a few people who partied a little too hard at Northgate.',
  'You were a bit tipsy and leaned against me. So I stood still and supported you.',
  "Then you turned around and looked up. Pajamas, messy hair, and a very tired face. I wasn't performing, but you still smiled at me.",
  'I smiled back. It took us a while to catch up to that smile.',
];

export const chapters = {
  c1: {
    n: 1, title: 'Fangs',
    text: 'Once upon a time, on Halloween weekend, a dark angel and a beautiful vampire had one very good kiss. So good a fang came off <3',
    photos: [
      { key: 'fangs_hall', alt: 'Madeline in a black corset and plastic vampire fangs, laughing, while Angelo hugs her from behind in black angel wings and a feather halo, in a dorm hallway.' },
      { key: 'fangs_zoo', alt: 'Angelo and Madeline at a Halloween party dressed as Nick and Judy from Zootopia, in front of a wall of yellow caution tape. She is wearing bunny ears and throwing a peace sign.' },
    ],
  },
  c2: {
    n: 2, title: 'Baking Date',
    text: 'We baked something really, really sweet. And after that we may have gotten a little carried away with the night, iykyk ;)',
    photos: [],
  },
  c3: {
    n: 3, title: 'Red Panda',
    text: 'I nervously paused behind my door, a basket of your favorite things and a letterboard with an important question on the other side of it. You said yes, and now we\'re here!',
    photos: [
      { key: 'ask_board', alt: 'Madeline smiling and holding a bouquet of red tulips. Behind her on the bed are a letterboard that reads May I be your boyfriend?, a round red panda plush, and a gift basket with chips, a card and a Minion mug.' },
    ],
    board: ['MAY I BE', 'YOUR', 'BOYFRIEND?'],
  },
  c4: {
    n: 4, title: '2-in-1 Birthday and Valentines',
    text: 'My first birthday away from home, and my first Valentine too. I hope that Spider-Man can sit next to the Red Panda forever!',
    photos: [
      { key: 'val_rose', alt: 'Angelo in a red sweater and Madeline in a cream polka-dot dress holding a single red rose, both smiling in front of a white door.' },
      { key: 'val_plush', alt: 'A Spider-Man plush and a round red panda plush sitting side by side against the pillows of a bed.' },
    ],
  },
  c5: {
    n: 5, title: 'Shower Time',
    text: "We said we'd be quick. We were NOT quick. Talking, reminiscing, making crazy hypotheticals, and hilarious jokes made us laugh so hard neither of us could breathe.",
    photos: [],
    whatifs: ['What if...', 'Omg imagine..', 'HAHA', "Stopppp I can't breathe!", '*giggling*', 'Remember that time...'],
  },
  c6: {
    n: 6, title: 'You Are Worth The Wait',
    text: 'We were only able to visit each other three times all summer. During the four hour drive there, I was hopeful. During the four hours back, I was quiet, but still glad. You are worth all the times I\'ve had to wait and more, my love <3',
    photos: [
      { key: 'summer_hill', date: 'May 31', alt: 'A selfie of the two of them under a wooden shelter, green Texas hill country and pink wildflowers behind them.' },
      { key: 'summer_matcha', date: 'July 5', alt: 'The two of them at a wooden table with two iced matcha drinks, paintings on the wall behind them.' },
      { key: 'summer_houston', date: 'Aug 9', alt: 'A mirror selfie in Houston: Angelo holding a small camera while Madeline leans her head on his shoulder.' },
    ],
  },
  c7: {
    n: 7, title: 'Mirror',
    text: "There's a dimple on the left side of your face which never fails to show up with the slightest smirk you make. It's one of my favorite things about you, and I look forward to it everytime I see you.",
    photos: [
      { key: 'mirror_ring', alt: 'Madeline doing her makeup in a round ring-light mirror, lip liner in hand, wearing bunny ears.' },
      { key: 'smirk', alt: 'Madeline smirking sideways at the camera and making a finger heart.', small: true }
    ],
  },
};

export const little = {
  a: { title: 'Bink bottle', text: 'Iced brown sugar oatmilk shaken espresso, one pump of white mocha :D' },
  b: { title: 'Lego tulips', text: "Tulips that bloom forever and never need water. Cool, right?",
    photos: [{ key: 'tulips', alt: 'A vase of Lego tulips in pink, red, yellow, orange and purple next to a laptop playing music.' }] },
  c: { title: 'Gaming desk', text: "Cyberpunk, It Takes Two, Black Clover, and most of the movies we've watched. All from here." },
  d: { title: 'Photobooth board', text: "Okay, we'll do this pose, and then this one... and of course we have to do the finger heart!",
    strips: [
      { key: 'strip_pink', alt: 'Color photobooth strip on pink gingham: four poses, one with a kiss on the cheek and one with a finger heart.' },
      { key: 'strip_chii', alt: 'Pink photobooth strip with cartoon stickers: four poses including a kiss and a hand heart.' },
      { key: 'strip_photoism', alt: 'Photoism strip of them in matching white tops and cat-ear headbands: peace signs, a cheek kiss, a finger heart.' },
      { key: 'strip_bwcheck', alt: 'Black and white strip of Madeline alone against a checkerboard, chin on her hands, then a finger on her lips, then a peace sign.' },
      { key: 'strip_boots', alt: 'Color strip from the Photo Booth Museum in Houston: three poses against a red and blue checkerboard.' },
      { key: 'strip_owl', alt: 'Black and white strip from The Owl: both grinning, then a kiss on the cheek, then a kiss.' },
      { key: 'strip_sepia', alt: 'Sepia strip against a starry background: smiling, a kiss on the cheek, smiling, then Madeline covering his eyes while laughing.' },
    ],
    tray: { key: 'booth_tray', alt: 'A pile of photobooth strips on a glass tray in Houston, black and white ones and color ones with a checkered background.' },
    videos: [
      { key: 'vid_owl', label: 'Photobooth clip from The Owl, black and white: the two of them laughing into each other.' },
      { key: 'vid_strip', label: 'Photoism clip: four quick frames of them in white tops and cat-ear headbands.' },
    ],
  },
};

export const lemons = {
  found: 'A Lem(on)... hehehe 👀',
  all: "Omg, how'd you find them all?! 🤫🤗", // Angelo's words, exactly
  ids: ['desk', 'fridge', 'tub'], // the bedroom bookshelf (id kept from when it sat on the desk), the top of the fridge, the tub (after its chapter)
};

export const ui = { // [mine], all of it
  next: 'Next',
  tapHint: 'tap anywhere',
  hubHint: 'Tap anything with a little dot on it.',
  hubHintPan: 'Tap anything with a little dot on it. Drag sideways to see the rest of the place.',
  mirrorLocked: 'Hey! Check out everything else before coming back here my love!',
  mirrorOpen: "Omg, I think something's up with the mirror. Check ittt!",
  back: 'Back to the apartment',
  littleBack: 'Okay',
  keepGoing: 'Keep going',
  finalButton: 'Yes to many more years? ♡',
  readText: 'Read as text',
  closeText: 'Back to the dots',
  medalsLabel: 'Progress',
  lemonLabel: 'A tiny lemon',
  noGL: "Oh no! This phone couldn't draw the dots, so here's everything as text and photos instead.",
};

export const credits = 'Sound effects from Pixabay, Mixkit and the Sonniss GDC bundle. Fonts: Fraunces, Gaegu and DM Sans (SIL Open Font License). I love you Madeline, happy 1 year <3';
