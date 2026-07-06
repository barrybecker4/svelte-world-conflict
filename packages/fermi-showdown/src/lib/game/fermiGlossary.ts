/** Words in Fermi prompts or answers that many third graders may not know yet. */
export type FermiGlossaryEntry = {
    pattern: RegExp;
    definition: string;
};

export const FERMI_GLOSSARY: FermiGlossaryEntry[] = [
    {
        pattern: /\bSHA-256\b/gi,
        definition:
            'A widely used cryptographic hashing algorithm that transforms any input into a unique, fixed-size 256-bit (32-byte) digital fingerprint. It is highly secure, irreversible, and ensures data integrity across blockchain networks, digital signatures, and secure.'
    },
    {
        pattern: /\bIPv6\b/gi,
        definition: 'The newer kind of internet address system. It allows far more addresses than IPv4.'
    },
    {
        pattern: /\bIPv4\b/gi,
        definition:
            'The older kind of internet address — like a street address for a computer on the internet. Each address is a 32-digit binary number.'
    },
    {
        pattern: /\b256-bit\b/gi,
        definition: 'Uses 256 binary digits (zeros and ones). That allows an enormous number of different combinations.'
    },
    {
        pattern: /\b32-bit\b/gi,
        definition: 'Uses 32 binary digits (zeros and ones). That allows about 4 billion different combinations.'
    },
    {
        pattern: /\bMilky Way\b/gi,
        definition: 'The spiral galaxy that holds our Sun, Earth, and the rest of our solar system.'
    },
    {
        pattern: /\bRoman Empire\b/gi,
        definition:
            'A huge ancient country centered in Rome that ruled much of Europe and the Mediterranean for hundreds of years.'
    },
    {
        pattern: /\bOlympic-size\b/gi,
        definition: 'Built to official Olympic swimming rules — about 50 meters long and 25 meters wide.'
    },
    {
        pattern: /\bwork-related\b/gi,
        definition: 'Connected to a job or workplace, not just messages to friends or family.'
    },
    {
        pattern: /\bice age\b/gi,
        definition: 'A long, cold time in Earth’s past when thick ice sheets covered large parts of the planet.'
    },
    {
        pattern: /\bblack holes?\b/gi,
        definition:
            'Places in space where gravity is so strong that not even light can escape. They form when very big stars collapse.'
    },
    {
        pattern: /\b(?:carbon dioxide|CO2)\b|CO₂/gi,
        definition:
            'A colorless gas in the air. Plants use it; animals breathe it out. Too much can trap heat on Earth.'
    },
    {
        pattern: /\btakeoff weight\b/gi,
        definition: 'The heaviest total mass an airplane is allowed to have when it leaves the ground.'
    },
    {
        pattern: /\bcruise speed\b/gi,
        definition: 'The steady speed an airplane uses for most of a long flight, after climbing and before landing.'
    },
    {
        pattern: /\blight-years?\b/gi,
        definition: 'How far light travels in one year — about 6 trillion miles. Used for huge space distances.'
    },
    {
        pattern: /\bAvogadro(?:['’]s)?\b/gi,
        definition:
            'A scientist’s name tied to a huge counting number (~6×10²³). One mole of anything has that many tiny pieces.'
    },
    {
        pattern: /\bwater molecules?\b/gi,
        definition: 'Tiny bits of water, each made of two hydrogen atoms and one oxygen atom (H₂O).'
    },
    {
        pattern: /\bquartz molecules?\b/gi,
        definition: 'Tiny repeating units of quartz, a common mineral in sand. Each unit has a few atoms.'
    },
    {
        pattern: /\bmolecules?\b/gi,
        definition: 'Very small particles made when two or more atoms stick together.'
    },
    {
        pattern: /\bmoles?\b/gi,
        definition:
            'A chemistry counting unit. One mole means about 6×10²³ tiny things (atoms, molecules, or other particles).'
    },
    {
        pattern: /\bbacteria\b/gi,
        definition: 'Very tiny living things, usually one cell each. Many are harmless; some can make you sick.'
    },
    {
        pattern: /\batoms?\b/gi,
        definition: 'The smallest bits of an element that still behave like that element.'
    },
    {
        pattern: /\bphotons?\b/gi,
        definition: 'Tiny packets of light energy. Light from the Sun is made of huge numbers of photons.'
    },
    {
        pattern: /\bneutrinos?\b/gi,
        definition:
            'Ghost-like particles from the Sun that pass through almost everything, including your body, without stopping.'
    },
    {
        pattern: /\bgalaxies\b/gi,
        definition: 'Huge islands of stars, gas, and dust held together by gravity. The Milky Way is one galaxy.'
    },
    {
        pattern: /\bgalaxy\b/gi,
        definition: 'A huge island of stars, gas, and dust held together by gravity.'
    },
    {
        pattern: /\bquartz\b/gi,
        definition: 'A very common hard mineral made of silicon and oxygen. Much sand is tiny pieces of quartz.'
    },
    {
        pattern: /\btransistors?\b/gi,
        definition: 'Microscopic on/off switches inside computer chips. Billions of them can fit on one chip.'
    },
    {
        pattern: /\bsubscribers?\b/gi,
        definition: 'People who pay to use a service, such as streaming video, every month.'
    },
    {
        pattern: /\bstreaming\b/gi,
        definition: 'Watching or listening over the internet as the data arrives, instead of downloading a file first.'
    },
    {
        pattern: /\btheat(?:er|re)s?\b/gi,
        definition: 'Movie houses where people watch films on a big screen, usually in a cinema building.'
    },
    {
        pattern: /\bcatalogued\b/gi,
        definition: 'Listed and recorded in an official list or database so people can find it later.'
    },
    {
        pattern: /\bCOVID(?:-19)?\b/gi,
        definition: 'A disease caused by a coronavirus that spread around the world starting in 2019.'
    },
    {
        pattern: /\bdinosaur(?:s)?\b/gi,
        definition: 'Reptiles that lived millions of years ago. Many were huge; birds evolved from small dinosaurs.'
    },
    {
        pattern: /\bsmartphones?\b/gi,
        definition: 'Mobile phones that can run apps, browse the web, and take photos.'
    },
    {
        pattern: /(?<!SHA-256 )\bhashes?\b/gi,
        definition:
            'Fixed-length secret codes made from data. Changing one letter in the input usually changes the whole code.'
    },
    {
        pattern: /\bobservable universe\b/gi,
        definition: 'All of space we can possibly see or detect from Earth with today’s tools.'
    },
    {
        pattern: /\bvacuum\b/gi,
        definition: 'Empty space with almost no air or matter in it.'
    },
    {
        pattern: /\bSiO₂\b/g,
        definition:
            'Silicon dioxide — the chemical name for quartz sand. One silicon atom and two oxygen atoms per unit.'
    },
    {
        pattern: /\bsolar neutrinos?\b/gi,
        definition: 'Neutrino particles born in nuclear reactions inside the Sun.'
    },
    {
        pattern: /\bsolar spectrum\b/gi,
        definition: 'The mix of colors and energies in sunlight spread out like a rainbow.'
    },
    {
        pattern: /\bgeodesic\b/gi,
        definition: 'The shortest path between two points on a curved surface, such as Earth shaped like a ball.'
    },
    {
        pattern: /\bmicrobiome\b/gi,
        definition: 'All the microbes living in and on a person or animal, especially in the gut.'
    },
    {
        pattern: /\bplatelets\b/gi,
        definition: 'Tiny blood cells that help clots form when you get a cut.'
    },
    {
        pattern: /\banucleate\b/gi,
        definition: 'Having no cell nucleus. Red blood cells are anucleate.'
    },
    {
        pattern: /\bantigen\b/gi,
        definition: 'A molecule on a germ or virus that your immune system can recognize and attack.'
    },
    {
        pattern: /\bPCR\b/g,
        definition: 'A lab method that copies tiny bits of genetic material so tests can find viruses or bacteria.'
    },
    {
        pattern: /\bpandemic\b/gi,
        definition: 'A disease spreading across many countries at the same time.'
    },
    {
        pattern: /\batmosphere\b/gi,
        definition: 'The layer of air wrapped around Earth.'
    },
    {
        pattern: /\borbit\b/gi,
        definition: 'A repeating path one object takes around another because of gravity.'
    },
    {
        pattern: /\bexponent\b/gi,
        definition: 'The small raised number that tells how many times to multiply a base number by itself.'
    },
    {
        pattern: /\bNBA\b/g,
        definition: 'National Basketball Association — the top professional basketball league in the United States.'
    },
    {
        pattern: /\bBoeing 747-400\b/g,
        definition: 'A very large four-engine passenger jet airliner nicknamed the “Jumbo Jet.”'
    },
    {
        pattern: /\bregular season\b/gi,
        definition: 'The main scheduled games in a sports league before the playoffs.'
    },
    {
        pattern: /\bdeck of\b/gi,
        definition: 'A full set of playing cards — usually 52 cards in four suits.'
    },
    {
        pattern: /\bMonopoly\b/g,
        definition: 'A famous board game where players buy properties and collect rent with play money.'
    },
    {
        pattern: /\bface value\b/gi,
        definition: 'The number printed on play money or a bond, not what it is worth in real life.'
    },
    {
        pattern: /\bAI\b/g,
        definition: 'Artificial intelligence — computer systems that can learn patterns and help solve hard problems.'
    },
    {
        pattern: /\bhuman cells?\b/gi,
        definition: 'The tiny building blocks that make up a person’s body.'
    },
    {
        pattern: /\bmicrobial cells?\b/gi,
        definition: 'Cells of microbes such as bacteria, which are much smaller than human body cells.'
    },
    {
        pattern: /\bdry weight\b/gi,
        definition: 'Mass measured after water is removed — used to compare ants and humans fairly.'
    },
    {
        pattern: /\bscalp\b/gi,
        definition: 'The skin on top of your head where hair grows.'
    },
    {
        pattern: /\breligious gathering\b/gi,
        definition: 'A very large meeting of people for worship or a holy festival.'
    },
    {
        pattern: /\bLibrary of Congress\b/gi,
        definition:
            'The national library of the United States in Washington, D.C. It keeps millions of books and records.'
    },
    {
        pattern: /\bhydrology\b/gi,
        definition: 'The science of water on Earth — rivers, rain, groundwater, and how they move.'
    },
    {
        pattern: /\bpopulation synthesis\b/gi,
        definition: 'Computer models that guess how many stars, planets, or black holes exist from what we can observe.'
    },
    {
        pattern: /\blaser ranging\b/gi,
        definition: 'Bouncing laser light off the Moon to measure its distance very precisely.'
    },
    {
        pattern: /\bneutron stars?\b/gi,
        definition: 'Ultra-dense leftovers of massive stars, about the size of a city but very heavy.'
    },
    {
        pattern: /\bbrown dwarfs?\b/gi,
        definition: 'Objects heavier than big planets but too small to shine like normal stars.'
    },
    {
        pattern: /\bhyperfine\b/gi,
        definition: 'A very tiny energy jump inside certain atoms, used to define precise clocks.'
    },
    {
        pattern: /\bcaesium\b/gi,
        definition: 'A soft metal element whose atoms tick very steadily and are used in atomic clocks.'
    },
    {
        pattern: /\brouting tables?\b/gi,
        definition: 'Lists inside internet routers that tell data packets which path to take next.'
    },
    {
        pattern: /\bcollision resistance\b/gi,
        definition: 'It is practically impossible for two different inputs to produce the same hash code.'
    },
    {
        pattern: /\bmarket trackers?\b/gi,
        definition: 'Companies that estimate how many products are sold by surveying stores and reports.'
    },
    {
        pattern: /\bMTOW\b/g,
        definition: 'Maximum takeoff weight — the heaviest an aircraft may be when it leaves the runway.'
    },
    {
        pattern: /\bKumbh Mela\b/gi,
        definition: 'A huge Hindu pilgrimage festival in India where millions bathe in sacred rivers.'
    },
    {
        pattern: /\bAn-225\b/g,
        definition: 'The Antonov An-225 Mriya — the heaviest airplane ever built. Only one was completed.'
    }
];
