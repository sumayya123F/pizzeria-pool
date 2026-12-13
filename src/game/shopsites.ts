// Every shop in town has its own little website: its own colours, type, pattern and words.
// One system (src/components/shop/site/*) draws them all from this config.

export const TOWN_NAME = 'Slice Street';

export type SiteFont = 'fredoka' | 'bagel' | 'anton' | 'caveat' | 'poppins' | 'serif';
export type SitePattern = 'dots' | 'stripes' | 'checks' | 'grid' | 'diag' | 'confetti' | 'lines' | 'rings' | 'stars';

export interface SiteBrand {
  kind: string;
  /** the pretend web address in the bar at the top */
  domain: string;
  tagline: string;
  /** heading font */
  font: SiteFont;
  pattern: SitePattern;
  /** 'solid': a header in the brand colour; 'paper': a light header with a brand stripe */
  header: 'solid' | 'paper';
  /** brand (white text sits on it), accent (dark text sits on it), tint (light page), deep (dark-mode page) */
  colors: { brand: string; accent: string; tint: string; deep: string };
  hero: { title: string; sub: string };
  /** the shopkeeper's job title */
  role: string;
  workPitch: string;
  shopPitch: string;
  about: { story: string; hours: string; address: string; fact: string };
  /** what the shopkeeper says at the till after you pay */
  thanks: string;
}

const B = (x: SiteBrand) => x;

export const SITES: Record<string, SiteBrand> = {
  Bakery: B({
    kind: 'Bakery', domain: 'rosas-bakery.crust', tagline: 'Baked at dawn, gone by lunch', font: 'caveat', pattern: 'dots', header: 'paper',
    colors: { brand: '#9C4A1A', accent: '#F6C98B', tint: '#FFF4E6', deep: '#24160D' },
    hero: { title: 'Cakes made to order, with love and too many sprinkles', sub: 'Birthday? Tuesday? Every day is a cake day at Rosa’s.' },
    role: 'Head baker', workPitch: 'Decorate birthday cakes for the queue: the right sponge, frosting, toppings and candles.', shopPitch: 'Treats for your customers and brownies for your gift bags.',
    about: { story: 'Rosa opened the bakery with one oven and her grandma’s recipe book. Now the smell of cinnamon reaches all the way to the park.', hours: 'Every day, 6am to 2pm', address: '4 Crumb Lane', fact: 'Rosa once baked a cake shaped like the town hall. The mayor ate the clock tower.' },
    thanks: 'Enjoy them while they’re warm!',
  }),
  Books: B({
    kind: 'Books', domain: 'dog-ear-books.crust', tagline: 'Every book a little bit loved', font: 'serif', pattern: 'lines', header: 'solid',
    colors: { brand: '#1F4E79', accent: '#E8B04A', tint: '#F5EFE3', deep: '#121A24' },
    hero: { title: 'Find your next favourite story', sub: 'New, old and slightly chewed (that was the shop dog).' },
    role: 'Bookseller', workPitch: 'Find the books readers ask for and stack them in the right order.', shopPitch: 'Books that make you a better chef.',
    about: { story: 'Mr. Okafor has read every book in the shop. Twice. Ask him anything, but be ready for a long answer.', hours: 'Mon to Sat, 9am to 7pm', address: '11 Ink Street', fact: 'The shop dog, Page, sleeps in the poetry corner. He prefers short poems.' },
    thanks: 'Happy reading, chef!',
  }),
  Gelato: B({
    kind: 'Gelato', domain: 'gelato-lido.crust', tagline: 'Seaside scoops, since forever', font: 'bagel', pattern: 'stripes', header: 'solid',
    colors: { brand: '#0E7C86', accent: '#F7B7CF', tint: '#EFFAF9', deep: '#0C1E20' },
    hero: { title: 'Scoops piled high, the way you like them', sub: 'Seven flavours, three cones, endless happy faces.' },
    role: 'Gelato maker', workPitch: 'Scoop cones and cups in the order customers ask, then add the toppings.', shopPitch: 'Little cups of gelato to keep waiting customers sweet.',
    about: { story: 'Lia churns every flavour in the back room each morning. The pistachio takes longest, so it tastes best.', hours: 'Every day, 11am to 9pm', address: '2 Lido Parade', fact: 'The striped umbrellas outside came from Lia’s grandad’s beach hut.' },
    thanks: 'Eat it before it melts!',
  }),
  Flowers: B({
    kind: 'Flowers', domain: 'petal-and-stem.crust', tagline: 'Little bunches, big smiles', font: 'caveat', pattern: 'dots', header: 'paper',
    colors: { brand: '#8E3B6E', accent: '#B9E2A8', tint: '#FBF1F6', deep: '#22121C' },
    hero: { title: 'Bouquets for every kind of happy', sub: 'Count the stems, pick the paper, tie it with a bow.' },
    role: 'Florist', workPitch: 'Make bouquets: count out the stems, wrap them and tie a ribbon.', shopPitch: 'Flowers and plants to brighten up your counter.',
    about: { story: 'June grows half the flowers herself, in a greenhouse behind the shop. The other half are grown by her very bossy neighbour.', hours: 'Tue to Sun, 8am to 5pm', address: '7 Bloom Row', fact: 'Sunflowers turn to face the sun. June’s turn to face the biscuit tin.' },
    thanks: 'They’ll last longer with fresh water!',
  }),
  Toys: B({
    kind: 'Toys', domain: 'tiny-town-toys.crust', tagline: 'Play first, grow up later', font: 'fredoka', pattern: 'confetti', header: 'solid',
    colors: { brand: '#1E5FD8', accent: '#FFC94A', tint: '#EEF4FF', deep: '#111A2E' },
    hero: { title: 'The happiest shop on the high street', sub: 'Teddies, trains and rockets, wrapped with the biggest bows in town.' },
    role: 'Chief of fun', workPitch: 'Wrap presents: the right toy, paper, bow and tag.', shopPitch: 'Cheerful things to sit on your counter.',
    about: { story: 'Bo tests every toy before it goes on the shelf. It’s very serious work. Mostly.', hours: 'Every day, 10am to 6pm', address: '15 Marble Street', fact: 'There is a train set in the window that has been running since the shop opened. Nobody knows where the off switch is.' },
    thanks: 'Have fun with it!',
  }),
  Café: B({
    kind: 'Café', domain: 'bean-there.crust', tagline: 'Good mornings start here', font: 'poppins', pattern: 'grid', header: 'paper',
    colors: { brand: '#5D3A1A', accent: '#E8C9A0', tint: '#F7EFE6', deep: '#1C130D' },
    hero: { title: 'Warm cups, friendly faces', sub: 'Coffee, cocoa, chai and the town’s best foam art.' },
    role: 'Barista', workPitch: 'Make drinks: the right cup, drink, milk and extras, with art on the foam.', shopPitch: 'Cold drinks for your fridge and crunchy treats.',
    about: { story: 'Sami learned foam art from a book and a lot of practice. The first hundred hearts looked like potatoes.', hours: 'Mon to Sat, 7am to 4pm', address: '9 Steam Street', fact: 'The café cat is called Latte. She is not allowed on the counter. She is always on the counter.' },
    thanks: 'Mind, it’s hot!',
  }),
  Barber: B({
    kind: 'Barber', domain: 'sharp-eddies.crust', tagline: 'Sharp cuts, sharper jokes', font: 'anton', pattern: 'diag', header: 'solid',
    colors: { brand: '#1E1E24', accent: '#E63B2E', tint: '#F1F2F4', deep: '#101013' },
    hero: { title: 'Walk in messy. Walk out sharp.', sub: 'Buzz cuts, bobs, mohawks and the odd blue quiff.' },
    role: 'Master barber', workPitch: 'Give customers the haircut and colour they ask for, then the finishing touch.', shopPitch: 'Look sharp in the kitchen.',
    about: { story: 'Eddie has cut hair on Slice Street for thirty years. He remembers every haircut and every joke you’ve told him.', hours: 'Tue to Sat, 9am to 6pm', address: '3 Comb Corner', fact: 'The striped pole outside spins faster on busy days. Eddie says it’s magic. It’s a switch.' },
    thanks: 'Looking sharp, chef!',
  }),
  Pets: B({
    kind: 'Pets', domain: 'paws-corner.crust', tagline: 'Happy pets, happy town', font: 'fredoka', pattern: 'dots', header: 'solid',
    colors: { brand: '#3F6E1F', accent: '#FFC94A', tint: '#F1F7EA', deep: '#121C0D' },
    hero: { title: 'Every tail wags at Paws Corner', sub: 'Puppies, kittens, bunnies and one very chatty parrot.' },
    role: 'Pet keeper', workPitch: 'Feed the animals: the right food in the right bowl, and a treat or two.', shopPitch: 'Cuddles with the shop cat, and toys for your counter.',
    about: { story: 'Nell looks after every animal like family. Biscuit the cat runs the shop; Nell just works here.', hours: 'Every day, 9am to 5pm', address: '6 Whisker Way', fact: 'Captain the parrot can say “pizza” in three voices.' },
    thanks: 'Biscuit says thank you too!',
  }),
  Music: B({
    kind: 'Music', domain: 'vinyl-grove.crust', tagline: 'Dig deep, find gold', font: 'bagel', pattern: 'rings', header: 'solid',
    colors: { brand: '#6A2C8C', accent: '#FFD24A', tint: '#F3EDF8', deep: '#150E1D' },
    hero: { title: 'Crates full of good vibes', sub: 'Rock, jazz, classical, pop, reggae and disco. Flip through!' },
    role: 'Record keeper', workPitch: 'Dig through the crates for the records customers want.', shopPitch: 'A soundtrack for your kitchen.',
    about: { story: 'Dex has a record for every mood, including “burnt toast” and “first day of summer”.', hours: 'Wed to Sun, noon to 8pm', address: '21 Groove Lane', fact: 'The listening booth used to be a phone box. It still rings sometimes.' },
    thanks: 'Turn it up!',
  }),
  Bikes: B({
    kind: 'Bikes', domain: 'spoke-and-pedal.crust', tagline: 'Two wheels, one smile', font: 'poppins', pattern: 'diag', header: 'paper',
    colors: { brand: '#C2410C', accent: '#FDE68A', tint: '#FFF6EC', deep: '#22150D' },
    hero: { title: 'Built by hand, ridden with joy', sub: 'Pick a frame, pick the wheels, ring the bell.' },
    role: 'Bike builder', workPitch: 'Build bikes to order: frame colour, wheels, bell, basket and extras.', shopPitch: 'Wheels and paint for faster deliveries.',
    about: { story: 'Pia builds every bike in the workshop out back. She can fix a puncture in under a minute, with her eyes closed (please don’t ask her to).', hours: 'Mon to Sat, 8am to 6pm', address: '12 Chain Road', fact: 'Pia’s first bike had three wheels and a horn shaped like a duck.' },
    thanks: 'Ride safe out there!',
  }),
  Deli: B({
    kind: 'Deli', domain: 'salt-and-thyme.crust', tagline: 'Stacked high since day one', font: 'anton', pattern: 'checks', header: 'solid',
    colors: { brand: '#3E5641', accent: '#E8B04A', tint: '#F7F3EA', deep: '#121A13' },
    hero: { title: 'Sandwiches built layer by layer', sub: 'Pick the bread, stack it right, wrap it tight.' },
    role: 'Sandwich boss', workPitch: 'Stack sandwiches: the right bread and fillings, in the right order.', shopPitch: 'Meats and cheese for your pizza kitchen.',
    about: { story: 'Marco’s family has run the deli for three generations. The pickles are older than Marco.', hours: 'Mon to Sat, 8am to 5pm', address: '5 Market Square', fact: 'The longest sandwich ever made here was as long as the shop. It took six people to carry it.' },
    thanks: 'Buon appetito, chef!',
  }),
  Sweets: B({
    kind: 'Sweets', domain: 'sugar-cube.crust', tagline: 'Pick and mix, mix and pick', font: 'bagel', pattern: 'confetti', header: 'solid',
    colors: { brand: '#C2185B', accent: '#FFD1E3', tint: '#FFF0F6', deep: '#23101A' },
    hero: { title: 'A bag of happy, filled by you', sub: 'Toffees, lollies, gummy bears and jelly beans, counted out just right.' },
    role: 'Sweet maker', workPitch: 'Fill sweet bags with exactly the sweets and counts customers ask for.', shopPitch: 'Sweets to hand to waiting customers.',
    about: { story: 'Coco makes the toffee in a copper pot that is older than the town clock.', hours: 'Every day, 10am to 7pm', address: '8 Candy Court', fact: 'There are exactly 1,204 jelly beans in the big jar. Coco counted. Twice.' },
    thanks: 'Don’t eat them all at once!',
  }),
  Tailor: B({
    kind: 'Tailor', domain: 'fine-stitch.crust', tagline: 'Made to measure, made with care', font: 'serif', pattern: 'lines', header: 'paper',
    colors: { brand: '#4B5320', accent: '#E0B030', tint: '#F6F4EA', deep: '#16180C' },
    hero: { title: 'Clothes that fit like a hug', sub: 'Pick the cut, the cloth, the pattern and the buttons.' },
    role: 'Tailor', workPitch: 'Sew outfits to order: the cut, colour, pattern and buttons.', shopPitch: 'Aprons, hats and an awning for your shop.',
    about: { story: 'Mrs. Ruiz has sewn wedding dresses, school uniforms and one very small coat for a dog.', hours: 'Tue to Sat, 9am to 5pm', address: '14 Thimble Street', fact: 'Her tape measure is 60 years old and still measures perfectly.' },
    thanks: 'Wear it well!',
  }),
  Cinema: B({
    kind: 'Cinema', domain: 'starlight-cinema.crust', tagline: 'Lights down, snacks up', font: 'anton', pattern: 'stars', header: 'solid',
    colors: { brand: '#B3122E', accent: '#FFD24A', tint: '#FFF1F1', deep: '#140A0E' },
    hero: { title: 'Now showing: The Last Slice', sub: 'A thriller about a pizza. Get your snacks before the lights go down!' },
    role: 'Projectionist', workPitch: 'Run the snack stand: popcorn, drinks and sweets before the film starts.', shopPitch: 'Popcorn to share and a night at the movies.',
    about: { story: 'Max has watched every film shown here, usually from the little window at the back.', hours: 'Shows at 4pm, 6pm and 8pm', address: '1 Reel Street', fact: 'The red seats came from an old theatre in the city. Seat F7 squeaks in the scary bits.' },
    thanks: 'Enjoy the film!',
  }),
  Pharmacy: B({
    kind: 'Pharmacy', domain: 'corner-pharmacy.crust', tagline: 'Feel better, friend', font: 'poppins', pattern: 'grid', header: 'paper',
    colors: { brand: '#23753A', accent: '#A8E0F0', tint: '#EEF8F1', deep: '#0E1E13' },
    hero: { title: 'Here to help, every day', sub: 'Vitamins counted carefully and plasters for every finger.' },
    role: 'Pharmacist', workPitch: 'Count vitamins into the right bottle and stick on the right label.', shopPitch: 'Burn cream for busy chefs, and more.',
    about: { story: 'Dr. Haddad knows everyone in town by name, and which plaster colour they like.', hours: 'Every day, 8am to 8pm', address: '10 Remedy Road', fact: 'The old wooden drawers behind the counter have 120 little handles.' },
    thanks: 'Take care of yourself!',
  }),
  Shoes: B({
    kind: 'Shoes', domain: 'sole-mates.crust', tagline: 'Happy feet start here', font: 'poppins', pattern: 'stripes', header: 'solid',
    colors: { brand: '#3A3FB0', accent: '#FF9F43', tint: '#F0F1FC', deep: '#12132A' },
    hero: { title: 'Find your perfect pair', sub: 'Trainers, boots, wellies and shoes for dancing.' },
    role: 'Shoe fitter', workPitch: 'Find the right shoes in the right colour, lace them and box them up.', shopPitch: 'Comfy shoes for long days in the kitchen.',
    about: { story: 'Lu can tell your shoe size just by looking. She has never been wrong. Well, once.', hours: 'Mon to Sat, 10am to 6pm', address: '17 Lace Lane', fact: 'The biggest boots in the shop belong to the town’s giant snowman costume.' },
    thanks: 'Walk tall!',
  }),
  Library: B({
    kind: 'Library', domain: 'town-library.crust', tagline: 'Borrow a world', font: 'serif', pattern: 'lines', header: 'paper',
    colors: { brand: '#6B4320', accent: '#9AD1C0', tint: '#F6F0E6', deep: '#1C140C' },
    hero: { title: 'Every shelf a new adventure', sub: 'Dinosaurs, space, the sea and more. Borrowing is free!' },
    role: 'Librarian', workPitch: 'Shelve returned books in the right sections, and add stickers to the loved ones.', shopPitch: 'Free cookbooks to borrow, and a few to keep.',
    about: { story: 'Ms. Park has looked after the library for twenty years. She can find any book in under ten seconds.', hours: 'Mon to Sat, 9am to 6pm', address: 'Library Green', fact: 'The library’s oldest book is a cookbook. Its best recipe is for pizza.' },
    thanks: 'Bring them back in three weeks!',
  }),
};
