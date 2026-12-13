// The books on the shelves at Willow Lane Library: short stories written for Slice Street, to buy in town and
// read at home. Every word here is made up for the game: the stories, the people in them and their authors.

export type BookKind = 'Picture story' | 'Joke book' | 'Cookbook' | 'Mystery' | 'Sea story' | 'Space story' | 'Comic' | 'Poems';

export interface BookPage {
  /** a big emoji picture at the top of the page */
  pic: string;
  /** one to three short sentences */
  text: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  kind: BookKind;
  /** the cover's colour */
  cover: string;
  /** the picture on the cover */
  emoji: string;
  /** dollars; 0 is free */
  price: number;
  /** a line on the back cover */
  blurb: string;
  pages: BookPage[];
}

const p = (pic: string, text: string): BookPage => ({ pic, text });

export const BOOKS: Book[] = [
  {
    id: 'sleepy-owl', title: 'Hoot Can’t Sleep', author: 'Mira Quill', kind: 'Picture story', cover: '#3E4A8C', emoji: '🦉', price: 0,
    blurb: 'A little owl tries everything to fall asleep.',
    pages: [
      p('🦉', 'Hoot was a little owl who lived in a big oak tree. Every night, all the other owls flew off to play.'),
      p('🌙', 'But one night Hoot felt sleepy. “Owls don’t sleep at night,” said his sister. “That’s silly.”'),
      p('🐑', 'Hoot counted sheep. One, two, three... the sheep started counting him back!'),
      p('🥛', 'Hoot drank warm milk. It gave him a milk moustache, but he was still awake.'),
      p('🌞', 'Then the sun came up, and Hoot gave a great big yawn.'),
      p('😴', 'Goodnight, Hoot. Or should we say good morning? Sleep tight, little owl.'),
    ],
  },
  {
    id: 'puddle-day', title: 'Dot and the Puddle Day', author: 'Fen Abara', kind: 'Picture story', cover: '#2F8FBF', emoji: '☔', price: 0,
    blurb: 'Rain, rain, don’t go away!',
    pages: [
      p('🌧️', 'It was raining on Slice Street. Dot pressed her nose on the window and sighed.'),
      p('🥾', 'Then she saw her yellow boots by the door. They looked ready for an adventure.'),
      p('💦', 'SPLASH! The first puddle was small. SPLOOSH! The second puddle was bigger.'),
      p('🐸', 'The third puddle had a frog in it. “Excuse me,” said Dot. The frog didn’t mind.'),
      p('🌈', 'When the rain stopped, a rainbow came out to see what all the splashing was about.'),
    ],
  },
  {
    id: 'cheesy-jokes', title: 'Knock Knock, Who’s Cheese?', author: 'Benny Grinwell', kind: 'Joke book', cover: '#F2B705', emoji: '🧀', price: 2,
    blurb: 'The cheesiest jokes in town. Groans guaranteed.',
    pages: [
      p('🍕', 'Why did the pizza go to the doctor? It was feeling a little saucy!'),
      p('🧀', 'What do you call cheese that isn’t yours? Nacho cheese!'),
      p('🍄', 'Why did the mushroom get invited to every party? Because he was a fun-guy!'),
      p('🚪', 'Knock knock! Who’s there? Olive. Olive who? Olive you, and I love pizza too!'),
      p('🍅', 'Why did the tomato turn red? It saw the salad dressing!'),
      p('🥖', 'What did the baker say to the bread? You’re my best friend, I knead you!'),
      p('😴', 'What do you call a sleeping pizza? A piZZZZa!'),
    ],
  },
  {
    id: 'pizza-tips', title: 'Little Chef’s Pizza Tips', author: 'Chef Tula Basso', kind: 'Cookbook', cover: '#C8432B', emoji: '👩‍🍳', price: 4,
    blurb: 'Seven tips to make your pizzas the best on the street.',
    pages: [
      p('🧼', 'Tip one: always wash your hands before you cook. Clean hands make happy pizzas.'),
      p('🫓', 'Tip two: stretch the dough gently from the middle out. If it tears, pinch it back together.'),
      p('🍅', 'Tip three: don’t drown it! A thin layer of sauce keeps the crust crispy.'),
      p('🧀', 'Tip four: spread the cheese all the way to the edges, so every bite gets some.'),
      p('🌿', 'Tip five: add fresh basil after baking, not before. It stays green and smells amazing.'),
      p('🔥', 'Tip six: a very hot oven bakes a pizza fast. Always ask a grown-up to help with the oven.'),
      p('😋', 'Tip seven: the best pizza is the one you share. Cut it into slices and invite your friends!'),
    ],
  },
  {
    id: 'missing-meatball', title: 'The Case of the Missing Meatball', author: 'Ivy Hollowell', kind: 'Mystery', cover: '#4B3B5C', emoji: '🔍', price: 5,
    blurb: 'Detective Pip has one clue, one magnifying glass and one hungry suspect.',
    pages: [
      p('🍝', 'At the Slice Street dinner, Mr Pepper’s plate had three meatballs. Then it had two.'),
      p('🕵️', 'Detective Pip took out her magnifying glass. “Nobody leave the table,” she said.'),
      p('🐾', 'There were tiny paw prints in the tomato sauce. They led under the table.'),
      p('🐱', 'The cat was asleep under the table. But cats don’t like tomato sauce, Pip thought.'),
      p('🐶', 'The paw prints went past the cat, round the chair and into a dog basket.'),
      p('🥩', 'There was Biscuit the puppy, with sauce on his nose and a very guilty face.'),
      p('😄', '“Case closed,” said Pip. Mr Pepper laughed and gave Biscuit his very own meatball.'),
    ],
  },
  {
    id: 'glass-whale', title: 'Captain Pebble and the Glass Whale', author: 'Rory Saltmarsh', kind: 'Sea story', cover: '#1C7A8C', emoji: '🐋', price: 6,
    blurb: 'A tiny boat, a brave captain and a whale you can see right through.',
    pages: [
      p('⛵', 'Captain Pebble had the smallest boat in the harbour. It was called the Teacup.'),
      p('🌊', 'One morning the sea went very still. Something huge was swimming under the Teacup.'),
      p('🐋', 'It was a whale made of glass! Pebble could see little fish swimming inside it like a lantern.'),
      p('😢', '“I’m lost,” said the whale. “I followed the moon and now I can’t find my family.”'),
      p('🧭', 'Pebble got out her compass and her map. “Your family sings in the deep blue bay. Follow me!”'),
      p('🎶', 'They sailed all day. At sunset they heard a song, and a whole family of glass whales came up shining.'),
      p('✨', 'The whales sparkled goodbye. And every night after that, the bay glowed for Captain Pebble.'),
    ],
  },
  {
    id: 'planet-plum', title: 'Rocket Rosie Goes to Planet Plum', author: 'Juno Starling', kind: 'Space story', cover: '#5B2A86', emoji: '🚀', price: 7,
    blurb: '3, 2, 1... blast off to the purplest planet in space.',
    pages: [
      p('🚀', 'Rosie built a rocket out of a cardboard box, three bottles and a lot of tape.'),
      p('🔢', '“Three, two, one, blast off!” The rocket rumbled, wobbled and zoomed into the sky.'),
      p('🌌', 'Past the clouds, past the moon, past a comet that waved hello.'),
      p('🪐', 'Rosie landed on Planet Plum. Everything was purple: purple rocks, purple sky, purple puddles.'),
      p('👽', 'A small green alien popped up. “Hello! You are our first visitor in a hundred years!”'),
      p('🍕', 'Rosie shared her lunch. The alien had never tasted pizza. “It’s out of this world!” it said.'),
      p('🏠', 'Rosie flew home in time for tea, with a purple rock in her pocket to prove it.'),
    ],
  },
  {
    id: 'super-slice', title: 'Super Slice! Issue #1', author: 'Zed Crumpton', kind: 'Comic', cover: '#E2412F', emoji: '🦸', price: 3,
    blurb: 'The crispiest hero in the city saves the day. Pow!',
    pages: [
      p('🏙️', 'PANEL 1: A quiet night in Crust City. Too quiet...'),
      p('😈', 'PANEL 2: “Ha ha ha!” cackles Doctor Soggy. “I will make every pizza in the city SOGGY!”'),
      p('🦸', 'PANEL 3: WHOOSH! “Not on my watch!” shouts SUPER SLICE, cape flapping in the wind.'),
      p('💥', 'PANEL 4: POW! BAM! Super Slice dodges the soggy-ray with a crispy cartwheel.'),
      p('🔥', 'PANEL 5: “Time to turn up the heat!” ZAP! The soggy-ray melts into a puddle of tomato soup.'),
      p('🍕', 'PANEL 6: The city cheers. “Thank you, Super Slice!” THE END... or is it? To be continued!'),
    ],
  },
  {
    id: 'snail-race', title: 'Shelly Wins the Race', author: 'Otto Fernley', kind: 'Picture story', cover: '#5E9E3A', emoji: '🐌', price: 1,
    blurb: 'Slow and steady, with a little help from friends.',
    pages: [
      p('🏁', 'Every year the garden had a big race. Shelly the snail always came last.'),
      p('🐞', 'This year the ladybird laughed. “You’re so slow, you’ll finish next week!”'),
      p('🐌', 'Shelly didn’t laugh. She just started, very slowly, and she didn’t stop.'),
      p('🌧️', 'Then it rained. The ladybird hid under a leaf. The grasshopper hid under a stone.'),
      p('🏆', 'But snails love rain! Shelly slid through the puddles and crossed the finish line first.'),
    ],
  },
  {
    id: 'garden-dragon', title: 'Grandpa’s Garden Dragon', author: 'Hettie Brambleworth', kind: 'Picture story', cover: '#D9762B', emoji: '🐉', price: 4,
    blurb: 'Grandpa says the dragon only eats weeds. Is he joking?',
    pages: [
      p('🌻', 'Grandpa had the best garden on the hill. “It’s all thanks to my dragon,” he said.'),
      p('🤔', 'Nobody believed him. Dragons are big and scary, and they live in castles.'),
      p('🥚', 'One day, under the pumpkin leaves, Sam found a green egg as big as a football.'),
      p('🐉', 'CRACK! Out came a tiny dragon. It sneezed a puff of warm smoke and smiled.'),
      p('🥕', 'The dragon ate all the weeds and kept the tomatoes warm on cold nights.'),
      p('💚', 'Now Sam helps Grandpa and the dragon every weekend. And yes, it still only eats weeds.'),
    ],
  },
  {
    id: 'seaside-poems', title: 'Little Poems by the Sea', author: 'Wren Calloway', kind: 'Poems', cover: '#3C8CFF', emoji: '🐚', price: 3,
    blurb: 'Short rhymes about shells, gulls and very cold toes.',
    pages: [
      p('🐚', 'I found a shell upon the sand. I held it close up to my ear. It whispered, “Hush, the sea is here.” So I put it back down, near.'),
      p('🦀', 'A crab walks sideways, left and right. He never goes straight, not even at night.'),
      p('🌊', 'The waves come in, the waves go out. They whisper, splash and sometimes shout.'),
      p('🦶', 'My toes went in the water. My toes came out quite blue. My toes have told me firmly: “No more swimming, thank you.”'),
      p('🐦', 'The seagull wants my sandwich. The seagull wants my chips. I’ll eat them very quickly, with my fingers and my lips!'),
    ],
  },
  {
    id: 'lighthouse-cat', title: 'The Lighthouse Cat', author: 'Ned Pennywhistle', kind: 'Sea story', cover: '#2B3A55', emoji: '🐈', price: 8,
    blurb: 'When the big lamp goes out, one small cat has a bright idea.',
    pages: [
      p('🗼', 'Marlin the cat lived at the top of the lighthouse, by the giant lamp that kept the boats safe.'),
      p('⛈️', 'One stormy night the lamp went POP and the lighthouse went dark.'),
      p('🚢', 'Far out at sea, a fishing boat was coming home. Without the light, it would hit the rocks!'),
      p('🔦', 'Marlin raced down the stairs, found the keeper’s torch and pushed it to the window with his nose.'),
      p('💡', 'Blink, blink, blink went the little torch. Out at sea, the captain saw it and steered away from the rocks.'),
      p('🐟', 'In the morning the fishermen climbed the hill to say thank you. They brought Marlin the biggest fish he had ever seen.'),
      p('😺', 'Now the lighthouse has a brand new lamp, and a brand new sign: “Keeper: Marlin the Cat.”'),
    ],
  },
];

export const BOOK_BY: Record<string, Book> = Object.fromEntries(BOOKS.map((b) => [b.id, b]));

/** Chef points the first time you read a book to the end. */
export const READ_BONUS = 3;
