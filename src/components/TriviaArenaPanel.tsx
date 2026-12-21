import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {resolveSafeMemberAvatar} from '../services/appMeta';
import {WatchlistEntry} from '../types/anime';

type ArenaCategory = 'all' | 'ANIME' | 'MANGA' | 'CINEMA';
type QuestionTier = 'Easy' | 'Medium' | 'Hard';

interface TriviaQuestion {
  id: string;
  franchise: string;
  tier: QuestionTier;
  xpReward: number;
  points: number;
  timedSeconds?: number;
  prompt: string;
  subtitle?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  fromVault?: boolean;
}

interface BankQuestionTemplate {
  id: string;
  franchise: string;
  matchKeys: string[];
  mediaCategory: 'ANIME' | 'MANGA' | 'CINEMA';
  tier: QuestionTier;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  timedSeconds?: number;
}

const TIER_XP_MAP: Record<QuestionTier, number> = {
  Easy: 15,
  Medium: 15,
  Hard: 40,
};

const TIER_POINTS_MAP: Record<QuestionTier, number> = {
  Easy: 100,
  Medium: 200,
  Hard: 350,
};

const LORE_QUESTION_BANK: BankQuestionTemplate[] = [
  // ===================== ANIME & MANGA — EASY (3 XP) =====================
  {
    id: 'sl-e1',
    franchise: 'Solo Leveling',
    matchKeys: ['solo leveling', 'ore dake level up', 'na honjaman level up'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'What command does Sung Jinwoo speak to extract shadows from fallen enemies?',
    options: ['Arise', 'Awaken', 'Dominion', 'Rebirth'],
    correctIndex: 0,
    explanation: 'Jinwoo activates his Shadow Extraction skill with the iconic command "Arise."',
  },
  {
    id: 'aot-e1',
    franchise: 'Attack on Titan',
    matchKeys: ['attack on titan', 'shingeki no kyojin'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Which three concentric walls originally shielded humanity inside Paradis?',
    options: [
      'Maria, Rose, and Sina',
      'Maria, Trost, and Stohess',
      'Shiganshina, Rose, and Liberio',
      'Karanes, Sina, and Marley',
    ],
    correctIndex: 0,
    explanation: 'Wall Maria, Wall Rose, and Wall Sina protected the territories of the Walls.',
  },
  {
    id: 'op-e1',
    franchise: 'One Piece',
    matchKeys: ['one piece'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Which Devil Fruit granted Monkey D. Luffy his rubber body?',
    options: ['Gomu Gomu no Mi', 'Mera Mera no Mi', 'Ope Ope no Mi', 'Bara Bara no Mi'],
    correctIndex: 0,
    explanation: 'Shanks’s crew brought the Gomu Gomu no Mi to Foosha Village, where Luffy ate it.',
  },
  {
    id: 'nar-e1',
    franchise: 'Naruto',
    matchKeys: ['naruto', 'shippuden'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Who leads Team 7 alongside Naruto Uzumaki, Sasuke Uchiha, and Sakura Haruno?',
    options: ['Kakashi Hatake', 'Might Guy', 'Asuma Sarutobi', 'Iruka Umino'],
    correctIndex: 0,
    explanation: 'Jonin Kakashi Hatake tests and mentors Team 7 with his famous bell exercise.',
  },
  {
    id: 'jjk-e1',
    franchise: 'Jujutsu Kaisen',
    matchKeys: ['jujutsu kaisen'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Whose cursed finger does Yuji Itadori swallow during the school attack?',
    options: ['Ryomen Sukuna', 'Suguru Geto', 'Mahito', 'Toji Fushiguro'],
    correctIndex: 0,
    explanation: 'Yuji swallows a special-grade finger of Ryomen Sukuna, becoming his vessel.',
  },
  {
    id: 'ds-e1',
    franchise: 'Demon Slayer',
    matchKeys: ['demon slayer', 'kimetsu no yaiba'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Which item does Nezuko Kamado wear in her mouth to restrain her demonic fangs?',
    options: ['A bamboo muzzle', 'A cursed talisman', 'A silver bell', 'A wooden seal'],
    correctIndex: 0,
    explanation: 'Giyu Tomioka places a bamboo gag over Nezuko’s mouth to keep her from biting.',
  },
  {
    id: 'dn-e1',
    franchise: 'Death Note',
    matchKeys: ['death note'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Which snack is the shinigami Ryuk obsessed with eating in the human world?',
    options: ['Apples', 'Strawberries', 'Dark chocolate', 'Sweet buns'],
    correctIndex: 0,
    explanation: 'Ryuk treats human apples as a delicacy and suffers withdrawal without them.',
  },
  {
    id: 'frieren-e1',
    franchise: 'Frieren',
    matchKeys: ['frieren', 'sousou no frieren'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Who were Frieren’s three companions in the Hero Party that defeated the Demon King?',
    options: [
      'Himmel, Heiter, and Eisen',
      'Stark, Fern, and Sein',
      'Kraft, Flamme, and Serie',
      'Himmel, Stark, and Eisen',
    ],
    correctIndex: 0,
    explanation: 'Hero Himmel, priest Heiter, warrior Eisen, and mage Frieren journeyed for ten years.',
  },
  {
    id: 'csm-e1',
    franchise: 'Chainsaw Man',
    matchKeys: ['chainsaw man'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'What is the name of Denji’s loyal Chainsaw Devil dog companion?',
    options: ['Pochita', 'Kon', 'Meowy', 'Beam'],
    correctIndex: 0,
    explanation: 'Pochita merges with Denji’s heart to keep him alive and fulfill his dreams.',
  },
  {
    id: 'bleach-e1',
    franchise: 'Bleach',
    matchKeys: ['bleach'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Which Soul Reaper transfers her powers to Ichigo Kurosaki in Karakura Town?',
    options: ['Rukia Kuchiki', 'Yoruichi Shihouin', 'Rangiku Matsumoto', 'Soifon'],
    correctIndex: 0,
    explanation: 'Rukia pierces Ichigo with her Zanpakuto while protecting his family from a Hollow.',
  },
  {
    id: 'fma-e1',
    franchise: 'Fullmetal Alchemist',
    matchKeys: ['fullmetal alchemist', 'hagane no renkinjutsushi'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'What physical limbs did Edward Elric lose during human transmutation and retrieving Alphonse’s soul?',
    options: [
      'His left leg and right arm',
      'Both arms',
      'His right leg and left eye',
      'His left arm and right leg',
    ],
    correctIndex: 0,
    explanation: 'Edward lost his left leg in the Gate and sacrificed his right arm to bind Al’s soul.',
  },
  {
    id: 'db-e1',
    franchise: 'Dragon Ball',
    matchKeys: ['dragon ball'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'Who gifted young Goku the Flying Nimbus cloud after he rescued a lost sea turtle?',
    options: ['Master Roshi', 'Grandpa Gohan', 'Korin', 'Kami'],
    correctIndex: 0,
    explanation: 'Master Roshi gifted Nimbus to Goku for rescuing his turtle; only the pure of heart can ride it.',
  },
  {
    id: 'sxf-e1',
    franchise: 'Spy x Family',
    matchKeys: ['spy x family', 'spy family'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'What secret supernatural ability does Anya Forger possess?',
    options: ['Telepathy (reading minds)', 'Future sight', 'Shadow manipulation', 'Super strength'],
    correctIndex: 0,
    explanation: 'Experiment "Subject 007" Anya can read the thoughts of people and animals nearby.',
  },
  {
    id: 'orv-e1',
    franchise: 'Omniscient Reader',
    matchKeys: ['omniscient reader', '전지적 독자 시점'],
    mediaCategory: 'ANIME',
    tier: 'Easy',
    prompt: 'What is the title of the obscure web novel Kim Dokja spent a decade reading until its apocalypse came true?',
    options: [
      'Three Ways to Survive in a Ruined World',
      'Chronicles of the Star Stream',
      'Return of the Scenario King',
      'Solo Regression of the Sword',
    ],
    correctIndex: 0,
    explanation: 'Dokja was the sole reader of "Three Ways to Survive in a Ruined World" through its finale.',
  },

  // ===================== ANIME & MANGA — MEDIUM (5 XP) =====================
  {
    id: 'sl-m1',
    franchise: 'Solo Leveling',
    matchKeys: ['solo leveling', 'ore dake level up', 'na honjaman level up'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Which fallen Blood-Red Commander becomes one of Sung Jinwoo’s earliest knight shadow soldiers?',
    options: ['Igris', 'Beru', 'Tank', 'Iron'],
    correctIndex: 0,
    explanation: 'Jinwoo defeats Blood-Red Commander Igris in the Job Change Quest and extracts his shadow.',
  },
  {
    id: 'aot-m1',
    franchise: 'Attack on Titan',
    matchKeys: ['attack on titan', 'shingeki no kyojin'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Which officer created Levi Ackerman’s signature reverse-grip blade style while raising him in the Underground?',
    options: ['Kenny Ackerman', 'Erwin Smith', 'Keith Shadis', 'Miche Zacharius'],
    correctIndex: 0,
    explanation: 'Kenny "the Ripper" Ackerman taught young Levi survival and his trademark knife grip.',
  },
  {
    id: 'op-m1',
    franchise: 'One Piece',
    matchKeys: ['one piece'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Which carpenter built both the Oro Jackson for Gol D. Roger and the Sea Train Puffing Tom?',
    options: ['Tom', 'Iceburg', 'Cutty Flam', 'Kaku'],
    correctIndex: 0,
    explanation: 'Legendary shipwright Tom built Roger’s ship and mentored Iceburg and Franky.',
  },
  {
    id: 'nar-m1',
    franchise: 'Naruto',
    matchKeys: ['naruto', 'shippuden'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What is the true identity of the Akatsuki founder Nagato’s Six Paths of Pain focal body (Deva Path)?',
    options: ['Yahiko', 'Jiraiya', 'Dan Kato', 'Obito Uchiha'],
    correctIndex: 0,
    explanation: 'Nagato honored his late friend Yahiko by making his corpse the Deva Path centerpiece.',
  },
  {
    id: 'jjk-m1',
    franchise: 'Jujutsu Kaisen',
    matchKeys: ['jujutsu kaisen'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What cursed technique allows Megumi Fushiguro to summon ten shikigami using hand puppets?',
    options: [
      'Ten Shadows Technique',
      'Limitless Cursed Spirit',
      'Projection Sorcery',
      'Idle Transfiguration',
    ],
    correctIndex: 0,
    explanation: 'Inherited within the Zenin Clan, the Ten Shadows Technique uses shadows as a medium.',
  },
  {
    id: 'ds-m1',
    franchise: 'Demon Slayer',
    matchKeys: ['demon slayer', 'kimetsu no yaiba'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Which flower does Nezuko’s blood-related immunity and Urokodaki’s Final Selection mountain ward rely on?',
    options: ['Wisteria', 'Blue Spider Lily', 'Crimson Camellia', 'Higanbana'],
    correctIndex: 0,
    explanation: 'Demons are repelled and poisoned by Wisteria blossoms; the Blue Spider Lily is Muzan’s obsession.',
  },
  {
    id: 'dn-m1',
    franchise: 'Death Note',
    matchKeys: ['death note'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What rule inside the Death Note ensures a Shinigami must die if they deliberately extend a human’s life out of affection?',
    options: [
      'Gelus’s sacrifice rule (saving a destined victim kills the Shinigami)',
      'The 23-day rule',
      'The Eye Deal half-lifespan clause',
      'The 13-day fake rule',
    ],
    correctIndex: 0,
    explanation: 'Shinigami Gelus turned to sand saving Misa Amane, leaving behind his notebook for Rem.',
  },
  {
    id: 'hxh-m1',
    franchise: 'Hunter x Hunter',
    matchKeys: ['hunter x hunter', 'hunter hunter'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What Nen category does Kurapika temporarily access whenever his eyes turn scarlet?',
    options: ['Specialization', 'Transmutation', 'Emission', 'Manipulation'],
    correctIndex: 0,
    explanation: 'Kurapika is normally a Conjurer, but becomes a Specialist during Emperor Time.',
  },
  {
    id: 'frieren-m1',
    franchise: 'Frieren',
    matchKeys: ['frieren', 'sousou no frieren'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Why did Frieren’s master Flamme train her to suppress her mana at all times?',
    options: [
      'To deceive arrogant demons into underestimating her true strength',
      'To conserve stamina across century-long winters',
      'To hide from the Holy Church’s inquisition',
      'To unlock hidden healing magic',
    ],
    correctIndex: 0,
    explanation: 'Demons judge status strictly by visible mana, making suppressed mana a lethal trap.',
  },
  {
    id: 'tog-m1',
    franchise: 'Tower of God',
    matchKeys: ['tower of god', 'kami no tou', 'sinui tap'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Which legendary needle weapon does Yuri Jahad lend Bam on the First Floor?',
    options: ['Black March', 'Green April', 'Kranos', 'White Oar'],
    correctIndex: 0,
    explanation: 'Princess Yuri lends Bam the 13 Month Series ignition weapon Black March to pass Headon’s test.',
  },
  {
    id: 'vinland-m1',
    franchise: 'Vinland Saga',
    matchKeys: ['vinland saga'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'Who defeats Thorfinn’s father Thors through an ambush in the Faroe Islands?',
    options: ['Askeladd', 'Thorkell', 'Floki', 'King Sweyn'],
    correctIndex: 0,
    explanation: 'Askeladd’s mercenary band ambushes Thors on Floki’s contract despite losing his duel.',
  },
  {
    id: 'csm-m1',
    franchise: 'Chainsaw Man',
    matchKeys: ['chainsaw man'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What is the name of the sniper Aki Hayakawa contracts with that only accepts part of his skin or senses?',
    options: ['The Curse & Future Devils', 'The Fox Devil', 'The Ghost Devil', 'The Angel Devil'],
    correctIndex: 1,
    explanation: 'Aki repeatedly feeds pieces of his body to summon the Fox Devil until Future Devil’s pact.',
  },
  {
    id: 'cg-m1',
    franchise: 'Code Geass',
    matchKeys: ['code geass'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What fatal flaw forces Lelouch vi Britannia to keep his Geass power carefully restricted on people?',
    options: [
      'He can only use his absolute obedience command once per person',
      'It permanently blinds him for 24 hours after every cast',
      'It only works on Britannian nobles',
      'It backfires if spoken through a microphone',
    ],
    correctIndex: 0,
    explanation: 'Lelouch’s Geass imposes an irreversible effect that cannot be re-applied to the same person.',
  },
  {
    id: 'sg-m1',
    franchise: 'Steins;Gate',
    matchKeys: ['steins;gate', 'steins gate'],
    mediaCategory: 'ANIME',
    tier: 'Medium',
    prompt: 'What mundane kitchen appliance accidentally triggers Okabe’s first D-Mail time-leap discovery?',
    options: [
      'A modified microwave connected to a cell phone',
      'An industrial CRT toaster',
      'A cryogenic mini-fridge',
      'A broken VCR deck',
    ],
    correctIndex: 0,
    explanation: 'The "PhoneWave (name subject to change)" sends text messages into the past and turns bananas into gel.',
  },

  // ===================== ANIME & MANGA — HARD (7 XP) =====================
  {
    id: 'sl-h1',
    franchise: 'Solo Leveling',
    matchKeys: ['solo leveling', 'ore dake level up', 'na honjaman level up'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Who is the true Shadow Monarch who chose Ashborn’s successor through the System?',
    options: [
      'Ashborn himself, via the Architect’s System design',
      'Antares, the Dragon Monarch',
      'Osborne, Ruler of Light',
      'Kandiaru acting against the Rulers',
    ],
    correctIndex: 0,
    explanation: 'Ashborn struck a deal with the Architect Kandiaru to test and pass the Black Heart to Jinwoo.',
  },
  {
    id: 'aot-h1',
    franchise: 'Attack on Titan',
    matchKeys: ['attack on titan', 'shingeki no kyojin'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Who does Eren Kruger mention right before injecting Grisha Yeager—memories Kruger shouldn’t yet know?',
    options: [
      'Mikasa and Armin',
      'Historia and Ymir',
      'Levi and Hange',
      'Carla and Keith',
    ],
    correctIndex: 0,
    explanation: 'Through the Attack Titan’s future memory transmission, Kruger tells Grisha to save Mikasa and Armin.',
  },
  {
    id: 'op-h1',
    franchise: 'One Piece',
    matchKeys: ['one piece'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'What is the true ancient name of the island Gol D. Roger called "Laugh Tale"?',
    options: [
      'Roger named it Laugh Tale himself after seeing Joy Boy’s treasure',
      'God Valley',
      'Elbaph Crown',
      'Lulusia Core',
    ],
    correctIndex: 0,
    explanation: 'Laugh Tale had no modern chart name until Roger laughed at Joy Boy’s tale and christened it.',
  },
  {
    id: 'jjk-h1',
    franchise: 'Jujutsu Kaisen',
    matchKeys: ['jujutsu kaisen'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Why was Satoru Gojo’s Domain Expansion "Unlimited Void" cut down to just 0.2 seconds in Shibuya Station?',
    options: [
      'To stun disaster curses without causing fatal brain damage to trapped civilians',
      'Because Prison Realm interrupted his hand sign',
      'To preserve cursed energy for his duel with Toji',
      'Because Sukuna countered from inside Yuji',
    ],
    correctIndex: 0,
    explanation: 'Gojo calculated that 0.2 seconds was the maximum non-fatal exposure civilians could recover from.',
  },
  {
    id: 'nar-h1',
    franchise: 'Naruto',
    matchKeys: ['naruto', 'shippuden'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'Which clan’s hidden sealing scrolls inspired Tobirama Senju’s Flying Raijin, later mastered by Minato?',
    options: [
      'Tobirama invented Flying Raijin himself (and refined seals with Uzumaki ties)',
      'Hyuga Main Branch',
      'Sarutobi Fire Archives',
      'Aburame Secret Codex',
    ],
    correctIndex: 0,
    explanation: 'Second Hokage Tobirama Senju originally developed Flying Raijin, Shadow Clones, and Edo Tensei.',
  },
  {
    id: 'fma-h1',
    franchise: 'Fullmetal Alchemist',
    matchKeys: ['fullmetal alchemist', 'hagane no renkinjutsushi'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'What unique alchemy system uses tectonic energy rather than the Earth’s crust to counter Father’s block?',
    options: [
      'Alkahestry (from Xing)',
      'Ishvalan Flame Craft',
      'Xerxes Circle Array',
      'Briggs Ice Alchemy',
    ],
    correctIndex: 0,
    explanation: 'May Chang’s Xingese Alkahestry draws from the "Dragon’s Pulse," bypassing Father’s Amestrian suppression.',
  },
  {
    id: 'frieren-h1',
    franchise: 'Frieren',
    matchKeys: ['frieren', 'sousou no frieren'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'Why did Qual’s lethal spell "Zoltraak" lose its unstoppable status by the time Frieren fought him 80 years later?',
    options: [
      'Human mages reverse-engineered it into "Basic Offensive Magic" and developed defensive barriers',
      'Qual’s staff lost its demon core seal',
      'Serie banned piercing spells after Flamme’s death',
      'Zoltraak only pierces iron armor, not modern mithril',
    ],
    correctIndex: 0,
    explanation: 'Humanity analyzed Zoltraak after Qual’s sealing, turning his demon spell into standard magic.',
  },
  {
    id: 'berserk-h1',
    franchise: 'Berserk',
    matchKeys: ['berserk'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'What crimson talisman did Griffith drop into the lake right before the Eclipse began?',
    options: [
      'The Crimson Behelit (Egg of the King)',
      'The Dragonslayer Hilt',
      'Zodd’s Broken Horn',
      'The Brand of Sacrifice Seal',
    ],
    correctIndex: 0,
    explanation: 'The Crimson Behelit returned to Griffith in his moment of total despair to summon the God Hand.',
  },
  {
    id: 'bleach-h1',
    franchise: 'Bleach',
    matchKeys: ['bleach'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'What spirit within Ichigo’s inner world actually impersonated "Zangetsu" during his early Soul Reaper training?',
    options: [
      'His Quincy power (manifestation of young Yhwach)',
      'White (his true Hollow Zanpakuto)',
      'Engetsu from Isshin Shiba',
      'Muramasa',
    ],
    correctIndex: 0,
    explanation: 'Old Man Zangetsu was the manifestation of Ichigo’s Quincy heritage, while Hollow White was his true Zanpakuto.',
  },
  {
    id: 'hxh-h1',
    franchise: 'Hunter x Hunter',
    matchKeys: ['hunter x hunter', 'hunter hunter'],
    mediaCategory: 'ANIME',
    tier: 'Hard',
    prompt: 'What silent game does Chimera Ant King Meruem repeatedly play with Komugi before the palace invasion?',
    options: ['Gungi', 'Shogi', 'Greed Chess', 'Go'],
    correctIndex: 0,
    explanation: 'Blind world champion Komugi defeats Meruem endlessly at the strategic board game Gungi.',
  },

  // ===================== CINEMA — EASY (3 XP) =====================
  {
    id: 'inc-e1',
    franchise: 'Inception',
    matchKeys: ['inception'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'What small personal object does Dom Cobb spin to verify whether he is still inside a dream?',
    options: ['A metal spinning top (totem)', 'A weighted silver coin', 'A brass pocket watch', 'A loaded red die'],
    correctIndex: 0,
    explanation: 'Originally Mal’s totem, the pewter top keeps spinning indefinitely inside dreams.',
  },
  {
    id: 'bb-e1',
    franchise: 'Breaking Bad',
    matchKeys: ['breaking bad'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'Which fast-food chicken chain does Gustavo Fring use as a front for his distribution empire?',
    options: ['Los Pollos Hermanos', 'El Pollo Dorado', 'Taco Cabeza', 'Cluckin’ Southwest'],
    correctIndex: 0,
    explanation: 'Gus Fring runs Los Pollos Hermanos across the American Southwest as a meticulous cover.',
  },
  {
    id: 'sq-e1',
    franchise: 'Squid Game',
    matchKeys: ['squid game'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'What player number does Seong Gi-hun wear throughout the first Squid Game tournament?',
    options: ['456', '001', '218', '067'],
    correctIndex: 0,
    explanation: 'Gi-hun is recruited last and enters the deadly competition as Player 456.',
  },
  {
    id: 'int-e1',
    franchise: 'Interstellar',
    matchKeys: ['interstellar'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'What name does Cooper’s daughter Murph give the mysterious invisible force knocking books from her shelf?',
    options: ['Her "Ghost"', 'Gravity Watch', 'The Tesseract', 'Plan B'],
    correctIndex: 0,
    explanation: 'Young Murph insists a "Ghost" sends Morse-coded binary coordinates from behind her bookcase.',
  },
  {
    id: 'par-e1',
    franchise: 'Parasite',
    matchKeys: ['parasite', 'gisaengchung'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'Which food does Mrs. Park ask housekeeper Chung-sook to prepare quickly with steak during the rainstorm?',
    options: ['Ram-don (Jjapaguri)', 'Kimchi Jjigae', 'Bibimbap', 'Japchae'],
    correctIndex: 0,
    explanation: 'Mrs. Park asks for ram-don topped with expensive hanwoo sirloin cubes.',
  },
  {
    id: 'dune-e1',
    franchise: 'Dune',
    matchKeys: ['dune'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'What precious resource found only on Arrakis enables interstellar spacing navigation?',
    options: ['The Spice Melange', 'Water of Life', 'Solaris Ore', 'Kyber Dust'],
    correctIndex: 0,
    explanation: 'Melange, harvested amid giant sandworms on Arrakis, extends life and powers Guild Navigators.',
  },
  {
    id: 'arc-e1',
    franchise: 'Arcane',
    matchKeys: ['arcane'],
    mediaCategory: 'CINEMA',
    tier: 'Easy',
    prompt: 'What are the twin sister protagonists of Piltover and Zaun originally named before Powder’s transformation?',
    options: ['Vi and Powder (Jinx)', 'Caitlyn and Jinx', 'Vi and Sevika', 'Mel and Powder'],
    correctIndex: 0,
    explanation: 'Sisters Violet (Vi) and Powder grow up in Zaun before tragedy transforms Powder into Jinx.',
  },

  // ===================== CINEMA — MEDIUM (5 XP) =====================
  {
    id: 'inc-m1',
    franchise: 'Inception',
    matchKeys: ['inception'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'Which Édith Piaf song signals an upcoming "kick" to wake Cobb’s team across dream layers?',
    options: [
      'Non, je ne regrette rien',
      'La Vie en rose',
      'Hymne à l’amour',
      'Sous le ciel de Paris',
    ],
    correctIndex: 0,
    explanation: 'The song’s horn blast slows down proportionally across deeper dream levels to warn the dreamers.',
  },
  {
    id: 'bb-m1',
    franchise: 'Breaking Bad',
    matchKeys: ['breaking bad'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'Which book sitting in Walter White’s bathroom finally reveals his Heisenberg identity to Hank Schrader?',
    options: [
      'Leaves of Grass (inscribed by Gale Boetticher)',
      'The Art of Synthesis',
      'Collected Poems of Whitman (from Jesse)',
      'Gray Matter Research Notes',
    ],
    correctIndex: 0,
    explanation: 'Gale’s inscription "To my other favorite W.W." matched the lab notebook Hank remembered.',
  },
  {
    id: 'int-m1',
    franchise: 'Interstellar',
    matchKeys: ['interstellar'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'Because of Gargantua’s gravitational time dilation, how long equals 1 hour on Miller’s ocean planet?',
    options: ['7 Earth years', '23 Earth years', '18 Earth months', '42 Earth years'],
    correctIndex: 0,
    explanation: 'Every hour on Miller’s planet passes 7 years back on Earth; their delay costs Romilly 23 years.',
  },
  {
    id: 'sq-m1',
    franchise: 'Squid Game',
    matchKeys: ['squid game'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'In the Marbles game, how does Player 001 (Oh Il-nam) give Gi-hun his final marble?',
    options: [
      'He pretends to lose his memory before revealing he knew Gi-hun cheated and gives his last marble freely',
      'He trades it for Gi-hun’s jacket number',
      'He loses a sudden-death odd/even guess legitimately',
      'He drops it intentionally into the drainage grate',
    ],
    correctIndex: 0,
    explanation: 'Il-nam calmly reveals his awareness and gifts Gi-hun his last marble as his "gganbu."',
  },
  {
    id: 'par-m1',
    franchise: 'Parasite',
    matchKeys: ['parasite', 'gisaengchung'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'What allergy does the Kim family exploit to get the Park family’s original housekeeper fired?',
    options: ['Peaches', 'Shellfish', 'Lilies', 'Pine nuts'],
    correctIndex: 0,
    explanation: 'They dust peach fuzz around the house so Moon-gwang appears to have contagious tuberculosis.',
  },
  {
    id: 'tdk-m1',
    franchise: 'The Dark Knight',
    matchKeys: ['the dark knight', 'dark knight'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'Why did Harvey Dent spare Maroni’s driver when flipping his coin in the car?',
    options: [
      'His coin landed heads (clean side), though the next flip doomed Maroni himself',
      'Gordon intercepted the vehicle first',
      'Batman shattered the window before the flip',
      'The driver confessed to Rachel’s kidnapping',
    ],
    correctIndex: 0,
    explanation: 'Two-Face’s burned coin spares the driver on the first flip, then shoots Maroni on the second.',
  },
  {
    id: 'matrix-m1',
    franchise: 'The Matrix',
    matchKeys: ['the matrix', 'matrix'],
    mediaCategory: 'CINEMA',
    tier: 'Medium',
    prompt: 'What glitch happens twice inside the hotel staircase, warning the crew that Agents just altered the Matrix?',
    options: [
      'A black cat walking past the doorway twice (déjà vu)',
      'A flickering elevator floor sign',
      'A woman in a red dress freezing mid-step',
      'Falling green raindrops stopping in mid-air',
    ],
    correctIndex: 0,
    explanation: 'Trinity immediately realizes déjà vu signals the Machines bricked up the exits to trap them.',
  },

  // ===================== CINEMA — HARD (7 XP) =====================
  {
    id: 'inc-h1',
    franchise: 'Inception',
    matchKeys: ['inception'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'According to Arthur, what specific detail makes the spinning top a flawed totem for Cobb himself?',
    options: [
      'It originally belonged to Mal—another person knows its exact weight and balance',
      'It only works inside Yusuf’s sedative compounds',
      'It stops spinning in Limbo after ten minutes',
      'A totem is meant to be broken in reality',
    ],
    correctIndex: 0,
    explanation: 'A totem must be unique and untouched by anyone else; Cobb’s actual secret totem is his wedding ring.',
  },
  {
    id: 'bb-h1',
    franchise: 'Breaking Bad',
    matchKeys: ['breaking bad'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Inside Casa Tranquila, how is the concealed pipe bomb on Hector Salamanca’s wheelchair triggered?',
    options: [
      'Hector Salamanca repeatedly ringing his wheelchair bell',
      'Walt remotely calling a burner phone',
      'Tyrus opening Gus Fring’s briefcase',
      'A magnetic sensor triggered at the doorway',
    ],
    correctIndex: 0,
    explanation: 'Hector Salamanca stares Gus down and rings his service bell to detonate the pipe bomb.',
  },
  {
    id: 'int-h1',
    franchise: 'Interstellar',
    matchKeys: ['interstellar'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Where does Cooper transmit the quantum data from Gargantua’s singularity inside the Tesseract?',
    options: [
      'Across the second hand of the wristwatch he gave Murph',
      'Through TARS’s optical laser into Brand’s cockpit',
      'Via Morse pulses in the bedroom dust storm',
      'Directly into NASA’s binary mainframe',
    ],
    correctIndex: 0,
    explanation: 'Cooper encodes the quantum data onto the ticking second hand of Murph’s childhood watch.',
  },
  {
    id: 'par-h1',
    franchise: 'Parasite',
    matchKeys: ['parasite', 'gisaengchung'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    prompt: 'How did Geun-sae secretly communicate with Mr. Park from the hidden basement bunker every night?',
    options: [
      'Blinking the staircase sensor lights in Morse code',
      'Leaving anonymous notes inside the wine cellar',
      'Tapping on the kitchen water pipes',
      'Whispering through the intercom ventilation shaft',
    ],
    correctIndex: 0,
    explanation: 'Geun-sae flickered the motion-sensor staircase lights in Morse code, which the Parks thought was faulty wiring.',
  },
  {
    id: 'dune-h1',
    franchise: 'Dune',
    matchKeys: ['dune'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    prompt: 'What creature or symbol does Paul Atreides’s chosen Fremen public name "Muad’Dib" represent?',
    options: [
      'The desert kangaroo mouse whose shadow moves across the second moon',
      'The base of the pillar holding up Sietch Tabr',
      'The crysknife carved from a sandworm tooth',
      'The blue-within-blue eyes of the spice navigator',
    ],
    correctIndex: 0,
    explanation: 'Paul chooses "Paul Muad’Dib," named after the resourceful Arrakis kangaroo mouse.',
  },
  {
    id: 'arc-h1',
    franchise: 'Arcane',
    matchKeys: ['arcane'],
    mediaCategory: 'CINEMA',
    tier: 'Hard',
    prompt: 'Which shimmer-stabilized substance did Viktor use alongside the Hexcore before it rejected organic decay?',
    options: [
      'His own blood infused with Singed’s Shimmer mutation',
      'Refined Brackern crystal dust from Jayce’s hammer',
      'Firelight sap harvested from Ekko’s tree',
      'Powder’s unstable blue monkey crystal',
    ],
    correctIndex: 0,
    explanation: 'Singed injected Viktor with refined Shimmer so his failing body could survive transmuting runes into the Hexcore.',
  },

  // ===================== MANGA — EASY (3 XP) =====================
  {
    id: 'mng-op-e1',
    franchise: 'One Piece Manga',
    matchKeys: ['one piece'],
    mediaCategory: 'MANGA',
    tier: 'Easy',
    prompt: 'In Chapter 1 of the One Piece manga, who loses an arm saving young Luffy from the Lord of the Coast?',
    options: ['Shanks', 'Portgas D. Ace', 'Silvers Rayleigh', 'Benn Beckman'],
    correctIndex: 0,
    explanation: 'Red-Haired Shanks sacrifices his left arm and entrusts Luffy with his straw hat until he becomes a great pirate.',
  },
  {
    id: 'mng-csm-e1',
    franchise: 'Chainsaw Man',
    matchKeys: ['chainsaw man'],
    mediaCategory: 'MANGA',
    tier: 'Easy',
    prompt: 'What devil merges with Denji’s heart to allow him to transform by pulling a starter cord?',
    options: ['Pochita (the Chainsaw Devil)', 'Power (the Blood Fiend)', 'Beam (the Shark Fiend)', 'Fox Devil'],
    correctIndex: 0,
    explanation: 'Pochita forms a contract with Denji, becoming his heart in exchange for seeing Denji’s dreams.',
  },
  {
    id: 'mng-jjk-e1',
    franchise: 'Jujutsu Kaisen Manga',
    matchKeys: ['jujutsu kaisen'],
    mediaCategory: 'MANGA',
    tier: 'Easy',
    prompt: 'How many cursed fingers of Ryomen Sukuna exist in total across the world?',
    options: ['20 fingers', '12 fingers', '10 fingers', '24 fingers'],
    correctIndex: 0,
    explanation: 'Sukuna’s indestructible remains were split into twenty special-grade cursed fingers.',
  },
  {
    id: 'mng-sl-e1',
    franchise: 'Solo Leveling Manhwa',
    matchKeys: ['solo leveling', 'na honjaman level up'],
    mediaCategory: 'MANGA',
    tier: 'Easy',
    prompt: 'Where does E-rank Hunter Sung Jinwoo awaken the mysterious "System" quest window?',
    options: [
      'Inside the Cartenon Temple Double Dungeon',
      'Inside the Jeju Island Ant Nest',
      'Inside the Red Gate of the Ice Elves',
      'At the bottom of the Demon Castle',
    ],
    correctIndex: 0,
    explanation: 'Surviving the hidden Cartenon Temple trial triggers the Player System awakening.',
  },

  // ===================== MANGA — MEDIUM (5 XP) =====================
  {
    id: 'mng-ber-m1',
    franchise: 'Berserk',
    matchKeys: ['berserk'],
    mediaCategory: 'MANGA',
    tier: 'Medium',
    prompt: 'What massive iron sword forged by Godot does Guts wield throughout his journey as the Black Swordsman?',
    options: ['Dragonslayer', 'Skull Edge', 'Raider’s Greatsword', 'Beherit Cleaver'],
    correctIndex: 0,
    explanation: 'The Dragonslayer is famously described as far too thick, heavy, and rough to be called a normal sword.',
  },
  {
    id: 'mng-vin-m1',
    franchise: 'Vinland Saga',
    matchKeys: ['vinland saga'],
    mediaCategory: 'MANGA',
    tier: 'Medium',
    prompt: 'What core philosophy from his father Thors eventually reshapes Thorfinn’s path in the Farmland arc?',
    options: [
      '“You have no enemies—no one has any enemies.”',
      '“The true warrior never drops his blade.”',
      '“Only blood repays an oath to Valhalla.”',
      '“Victory belongs solely to the king of Denmark.”',
    ],
    correctIndex: 0,
    explanation: 'Thors’s words—"A true warrior needs no sword" and "You have no enemies"—define Thorfinn’s redemption.',
  },
  {
    id: 'mng-vag-m1',
    franchise: 'Vagabond',
    matchKeys: ['vagabond'],
    mediaCategory: 'MANGA',
    tier: 'Medium',
    prompt: 'What was Miyamoto Musashi’s original birth name before Takuan Soho gave him his new identity?',
    options: ['Shinmen Takezo', 'Sasaki Kojiro', 'Hon’iden Matahachi', 'Yoshioka Seijuro'],
    correctIndex: 0,
    explanation: 'Wild and feared in Miyamoto village as Shinmen Takezo, he took the name Miyamoto Musashi after Takuan intervened.',
  },
  {
    id: 'mng-mon-m1',
    franchise: 'Monster',
    matchKeys: ['monster'],
    mediaCategory: 'MANGA',
    tier: 'Medium',
    prompt: 'In Naoki Urasawa’s Monster, what moral choice puts neurosurgeon Dr. Kenzo Tenma on the run years later?',
    options: [
      'Choosing to operate on young Johan Liebert before the city’s mayor',
      'Refusing to testify against Eisler Memorial’s director',
      'Destroying Eva Heinemann’s hospital records',
      'Burning down the 511 Kinderheim orphanage',
    ],
    correctIndex: 0,
    explanation: 'Tenma followed his conscience to save the boy who arrived first—unaware Johan would grow into a ruthless manipulator.',
  },

  // ===================== MANGA — HARD (7 XP) =====================
  {
    id: 'mng-kng-h1',
    franchise: 'Kingdom',
    matchKeys: ['kingdom'],
    mediaCategory: 'MANGA',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'Which young Qin king aims to unify China’s Seven Warring States alongside Shin?',
    options: ['Ei Sei', 'Ouki', 'Riboku', 'Kanki'],
    correctIndex: 0,
    explanation: 'Ei Sei strives to end 500 years of warfare by forging a unified legal empire with Shin as his Greatest General.',
  },
  {
    id: 'mng-orv-h1',
    franchise: 'Omniscient Reader',
    matchKeys: ['omniscient reader', 'jeonjijeok dokja'],
    mediaCategory: 'MANGA',
    tier: 'Hard',
    timedSeconds: 18,
    prompt: 'What webnovel was Kim Dokja the sole remaining reader of right before the scenarios began in reality?',
    options: [
      'Three Ways to Survive the Apocalypse',
      'Chronicles of the Regressor’s Tower',
      'The Seventh Demon Constellation',
      'Star Stream Genesis',
    ],
    correctIndex: 0,
    explanation: 'Dokja read all 3,149 chapters of Three Ways to Survive the Apocalypse across ten years, giving him complete foreknowledge.',
  },
  {
    id: 'mng-tg-h1',
    franchise: 'Tokyo Ghoul',
    matchKeys: ['tokyo ghoul'],
    mediaCategory: 'MANGA',
    tier: 'Hard',
    prompt: 'What ward coffee shop served as the peaceful refuge run by Yoshimura for non-violent ghouls?',
    options: ['Anteiku', 'Aogiri Tree', 'Helter Skelter', ':re Cafe'],
    correctIndex: 0,
    explanation: 'Anteiku in the 20th Ward was Yoshimura’s sanctuary where Ken Kaneki learned to survive without hunting.',
  },
  {
    id: 'mng-sd-h1',
    franchise: 'Slam Dunk',
    matchKeys: ['slam dunk'],
    mediaCategory: 'MANGA',
    tier: 'Hard',
    prompt: 'What jersey number does self-proclaimed "basketball genius" Hanamichi Sakuragi wear for Shohoku High?',
    options: ['#10', '#7', '#11', '#4'],
    correctIndex: 0,
    explanation: 'Sakuragi wears Shohoku’s #10 red jersey alongside Rukawa (#11) and captain Akagi (#4).',
  },
];

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  const rng = mulberry32(seed || 1);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeTitleMatch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesEntryToBank(entry: WatchlistEntry, tpl: BankQuestionTemplate): boolean {
  const haystack = normalizeTitleMatch(entry.title);
  if (!haystack) return false;
  return tpl.matchKeys.some((k) => haystack.includes(normalizeTitleMatch(k)));
}

function toTriviaQuestion(tpl: BankQuestionTemplate, index: number, fromVault: boolean, seed: number): TriviaQuestion {
  const indexed = tpl.options.map((text, idx) => ({text, isCorrect: idx === tpl.correctIndex}));
  const optionSeed = hashSeed(`${seed}:${tpl.id}:${index}:opts`);
  const shuffledOpts = seededShuffle(indexed, optionSeed);
  const correctIndex = shuffledOpts.findIndex((o) => o.isCorrect);
  const xpReward = TIER_XP_MAP[tpl.tier];

  return {
    id: `${tpl.id}-${index}`,
    franchise: tpl.franchise,
    tier: tpl.tier,
    xpReward,
    points: TIER_POINTS_MAP[tpl.tier],
    timedSeconds: tpl.timedSeconds,
    prompt: tpl.prompt,
    subtitle: `${fromVault ? 'From Your Vault' : 'Ryuxy Lore'} · ${tpl.franchise} · +${xpReward} XP`,
    options: shuffledOpts.map((o) => o.text),
    correctIndex: Math.max(0, correctIndex),
    explanation: tpl.explanation,
    fromVault,
  };
}

function buildDailyQuestions(
  category: ArenaCategory,
  dateKey: string,
  myWatchlist: WatchlistEntry[]
): {questions: TriviaQuestion[]; matchedVaultTitlesCount: number} {
  const baseSeed = hashSeed(`${dateKey}:${category}`);

  // Eligible user vault titles: strictly Completed or actively Watching (> 0 episodes/chapters)
  const vaultEntries = myWatchlist.filter(
    (w) => w.status === 'completed' || (w.status === 'watching' && (w.episodesWatched || 0) > 0)
  );
  const categoryVault = vaultEntries.filter((w) => {
    const mt = w.mediaType || 'ANIME';
    if (category === 'ANIME') return mt === 'ANIME';
    if (category === 'MANGA') return mt === 'MANGA';
    if (category === 'CINEMA') return mt === 'CINEMA';
    return true;
  });

  const bankForCategory = LORE_QUESTION_BANK.filter((q) =>
    category === 'all' ? true : q.mediaCategory === category
  );

  const matchedFranchises = new Set<string>();
  const vaultMatchedTemplates: BankQuestionTemplate[] = [];

  for (const tpl of bankForCategory) {
    const hitsVault = categoryVault.some((entry) => matchesEntryToBank(entry, tpl));
    if (hitsVault) {
      vaultMatchedTemplates.push(tpl);
      matchedFranchises.add(tpl.franchise);
    }
  }

  const usedIds = new Set<string>();
  const pickTierQuestions = (
    tier: QuestionTier,
    targetCount: number,
    seedOffset: number
  ): {tpl: BankQuestionTemplate; fromVault: boolean}[] => {
    const vaultTier = seededShuffle(
      vaultMatchedTemplates.filter((q) => q.tier === tier),
      baseSeed + seedOffset
    );

    const chosen: {tpl: BankQuestionTemplate; fromVault: boolean}[] = [];
    const usedFranchises = new Set<string>();
    for (const q of vaultTier) {
      if (chosen.length >= targetCount) break;
      if (!usedFranchises.has(q.franchise) && !usedIds.has(q.id)) {
        chosen.push({tpl: q, fromVault: true});
        usedFranchises.add(q.franchise);
        usedIds.add(q.id);
      }
    }
    for (const q of vaultTier) {
      if (chosen.length >= targetCount) break;
      if (!usedIds.has(q.id)) {
        chosen.push({tpl: q, fromVault: true});
        usedIds.add(q.id);
      }
    }
    return chosen;
  };

  // 5-question daily format strictly from user's watched/completed vault titles:
  // 4 regular questions (2 Easy + 2 Medium, +15 XP each) + 1 timed 15s Boss (Hard, +40 XP) = 100 XP/day
  const ordered = [
    ...pickTierQuestions('Easy', 2, 11),
    ...pickTierQuestions('Medium', 2, 29),
    ...pickTierQuestions('Hard', 1, 53),
  ];

  // If a tier lacked questions inside watched titles, top up strictly from remaining watched-title questions (never unwatched titles)
  if (ordered.length < 5) {
    const remainingVault = seededShuffle(
      vaultMatchedTemplates.filter((q) => !usedIds.has(q.id)),
      baseSeed + 97
    );
    for (const q of remainingVault) {
      if (ordered.length >= 5) break;
      usedIds.add(q.id);
      ordered.push({tpl: q, fromVault: true});
    }
    const tierRank: Record<QuestionTier, number> = {Easy: 0, Medium: 1, Hard: 2};
    ordered.sort((a, b) => tierRank[a.tpl.tier] - tierRank[b.tpl.tier]);
  }

  const slotCounts = [0, 0, 0, 0];
  const questions: TriviaQuestion[] = [];

  for (let idx = 0; idx < ordered.length; idx += 1) {
    const item = ordered[idx];
    let candidate = toTriviaQuestion(item.tpl, idx + 1, item.fromVault, baseSeed + idx * 19);

    const violatesRules = (ansIdx: number) => {
      if ((slotCounts[ansIdx] ?? 0) >= 4) return true;
      if (
        questions.length >= 2 &&
        questions[questions.length - 1].correctIndex === ansIdx &&
        questions[questions.length - 2].correctIndex === ansIdx
      ) {
        return true;
      }
      return false;
    };

    if (violatesRules(candidate.correctIndex)) {
      const indexedOpts = item.tpl.options.map((text, optIdx) => ({
        text,
        isCorrect: optIdx === item.tpl.correctIndex,
      }));
      for (let attempt = 1; attempt <= 16; attempt += 1) {
        const rebalanceSeed = hashSeed(`${baseSeed}:${item.tpl.id}:${idx}:rebalance:${attempt}`);
        const reshuffled = seededShuffle(indexedOpts, rebalanceSeed);
        const nextCorrect = Math.max(
          0,
          reshuffled.findIndex((o) => o.isCorrect)
        );
        if (!violatesRules(nextCorrect)) {
          candidate = {
            ...candidate,
            options: reshuffled.map((o) => o.text),
            correctIndex: nextCorrect,
          };
          break;
        }
      }
    }

    // Ensure the final Boss question always has a 15-second timer
    if (idx === ordered.length - 1 && candidate.tier === 'Hard' && !candidate.timedSeconds) {
      candidate = {...candidate, timedSeconds: 15};
    }

    slotCounts[candidate.correctIndex] = (slotCounts[candidate.correctIndex] ?? 0) + 1;
    questions.push(candidate);
  }

  return {
    questions,
    matchedVaultTitlesCount: matchedFranchises.size,
  };
}

export const TriviaArenaPanel: React.FC = () => {
  const {
    user,
    currentUserProfile,
    watchlistArray,
    arenaScores,
    submitArenaScore,
    triviaDaily,
    openPublicProfile,
    deletedUids,
    staffSettings,
    activeAvatarUrl,
  } = useVault();
  const [category, setCategory] = useState<ArenaCategory>('all');
  const [roundCategory, setRoundCategory] = useState<ArenaCategory>('all');
  const [phase, setPhase] = useState<'lobby' | 'playing' | 'summary'>('lobby');
  const [roundQuestions, setRoundQuestions] = useState<TriviaQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [xpEarned, setXpEarned] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [roundStreak, setRoundStreak] = useState(0);
  const [tierBreakdown, setTierBreakdown] = useState<
    Record<QuestionTier, {correct: number; total: number; xp: number}>
  >({
    Easy: {correct: 0, total: 2, xp: 0},
    Medium: {correct: 0, total: 2, xp: 0},
    Hard: {correct: 0, total: 1, xp: 0},
  });
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const submittingRef = useRef(false);
  const xpEarnedRef = useRef(0);
  const deadlineRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      deadlineRef.current = null;
    };
  }, []);

  const [todayKey, setTodayKey] = useState(() => getTodayKey());
  useEffect(() => {
    const syncToday = () => {
      const next = getTodayKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  const {questions, matchedVaultTitlesCount} = useMemo(
    () => buildDailyQuestions(category, todayKey, watchlistArray),
    [category, todayKey, watchlistArray]
  );

  const alreadyPlayedToday = triviaDaily.dateKey === todayKey && triviaDaily.completedRuns >= 1;
  const xpToday = triviaDaily.dateKey === todayKey ? triviaDaily.xpEarnedToday : 0;

  const activeQuestions = phase === 'lobby' ? questions : roundQuestions;

  const roundTierSummary = useMemo(() => {
    const easy = questions.filter((q) => q.tier === 'Easy').length;
    const medium = questions.filter((q) => q.tier === 'Medium').length;
    const hard = questions.filter((q) => q.tier === 'Hard').length;
    const maxXp = Math.min(100, questions.reduce((sum, q) => sum + q.xpReward, 0));
    return {easy, medium, hard, maxXp};
  }, [questions]);

  const currentQ = activeQuestions[qIdx];

  useEffect(() => {
    if (phase !== 'playing' || !currentQ?.timedSeconds || selectedOpt !== null || timedOut) {
      deadlineRef.current = null;
      return;
    }
    if (deadlineRef.current === null) {
      deadlineRef.current = Date.now() + currentQ.timedSeconds * 1000;
      setTimeLeft(currentQ.timedSeconds);
    }
    const tick = () => {
      if (deadlineRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        deadlineRef.current = null;
        setTimedOut(true);
        setRoundStreak(0);
      }
    };
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [phase, currentQ, selectedOpt, timedOut]);

  const startRound = () => {
    if (alreadyPlayedToday || questions.length === 0) return;
    const snap = [...questions];
    setRoundQuestions(snap);
    setRoundCategory(category);
    setPhase('playing');
    setQIdx(0);
    setSelectedOpt(null);
    setTimedOut(false);
    const firstTimed = snap[0]?.timedSeconds ?? null;
    deadlineRef.current = firstTimed ? Date.now() + firstTimed * 1000 : null;
    setTimeLeft(firstTimed);
    setScore(0);
    xpEarnedRef.current = 0;
    setXpEarned(0);
    setCorrectCount(0);
    setRoundStreak(0);
    setSaveStatus('idle');
    setTierBreakdown({
      Easy: {correct: 0, total: roundTierSummary.easy, xp: 0},
      Medium: {correct: 0, total: roundTierSummary.medium, xp: 0},
      Hard: {correct: 0, total: roundTierSummary.hard, xp: 0},
    });
  };

  const handleChooseOption = (optIdx: number) => {
    if (selectedOpt !== null || timedOut || !currentQ) return;
    const remainingSecs =
      deadlineRef.current !== null
        ? Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000))
        : timeLeft ?? 0;
    deadlineRef.current = null;
    setSelectedOpt(optIdx);
    const isCorrect = optIdx === currentQ.correctIndex;
    if (isCorrect) {
      const bonusSpeed = currentQ.timedSeconds && remainingSecs ? remainingSecs * 10 : 0;
      const headroom = Math.max(0, 100 - xpEarnedRef.current);
      const deltaXp = Math.min(currentQ.xpReward, headroom);
      xpEarnedRef.current += deltaXp;
      setScore((s) => s + currentQ.points + bonusSpeed);
      setXpEarned(xpEarnedRef.current);
      setCorrectCount((c) => c + 1);
      setRoundStreak((st) => st + 1);
      setTierBreakdown((prev) => ({
        ...prev,
        [currentQ.tier]: {
          ...prev[currentQ.tier],
          correct: prev[currentQ.tier].correct + 1,
          xp: prev[currentQ.tier].xp + deltaXp,
        },
      }));
    } else {
      setRoundStreak(0);
    }
  };

  const handleNext = async () => {
    if (qIdx + 1 < activeQuestions.length) {
      const nextIdx = qIdx + 1;
      const nextTimed = activeQuestions[nextIdx]?.timedSeconds ?? null;
      deadlineRef.current = nextTimed ? Date.now() + nextTimed * 1000 : null;
      setQIdx(nextIdx);
      setSelectedOpt(null);
      setTimedOut(false);
      setTimeLeft(nextTimed);
    } else {
      if (submittingRef.current) return;
      submittingRef.current = true;
      deadlineRef.current = null;
      setPhase('summary');
      setSubmitting(true);
      setSaveStatus('saving');
      try {
        await submitArenaScore({
          category: roundCategory,
          score,
          xpEarned: Math.min(100, xpEarnedRef.current),
          correctCount,
          totalQuestions: activeQuestions.length,
        });
        if (mountedRef.current) {
          setSaveStatus('saved');
        }
      } catch {
        if (mountedRef.current) {
          setSaveStatus('error');
        }
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) {
          setSubmitting(false);
        }
      }
    }
  };

  const todaysScores = useMemo(() => {
    const excluded = new Set([...(deletedUids ?? []), ...(staffSettings.bannedUids ?? [])]);
    return [...arenaScores]
      .filter((s) => s.dateKey === todayKey && !excluded.has(s.uid))
      .map((s) => ({
        ...s,
        displayName:
          (user && s.uid === user.uid ? currentUserProfile.displayName : undefined) ||
          s.displayName,
        photoURL:
          resolveSafeMemberAvatar(s.uid, s.photoURL, user?.uid, activeAvatarUrl) || undefined,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);
  }, [
    arenaScores,
    todayKey,
    deletedUids,
    staffSettings.bannedUids,
    user?.uid,
    currentUserProfile.displayName,
    activeAvatarUrl,
  ]);

  const tierBadgeClass = (tier: QuestionTier) => {
    if (tier === 'Easy') return 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300';
    if (tier === 'Medium') return 'bg-sky-500/15 border-sky-400/35 text-sky-300';
    return 'bg-amber-500/15 border-amber-400/40 text-amber-300';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Arena Stage */}
      <div className="lg:col-span-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                Daily Trivia Arena
              </h2>
              <p className="text-xs text-[var(--rx-text-muted)] flex flex-wrap items-center gap-1.5">
                <span>
                  {questions.length > 0
                    ? `${questions.length} Lore & Plot Questions · Strictly From Watched & Completed`
                    : 'Lore & Plot Questions · Strictly From Watched & Completed'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {matchedVaultTitlesCount > 0
                    ? `Vault Only (${matchedVaultTitlesCount} watched ${
                        matchedVaultTitlesCount === 1 ? 'franchise' : 'franchises'
                      })`
                    : 'No Watched Bank Matches'}
                </span>
                <span>·</span>
                <span className="font-mono">{xpToday} / 100 XP today</span>
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Arena categories"
            className="flex items-center gap-5 border-b border-white/[0.07] w-full sm:w-auto overflow-x-auto no-scrollbar"
          >
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'ANIME', label: 'Anime'},
                {id: 'MANGA', label: 'Manga'},
                {id: 'CINEMA', label: 'Cinema'},
              ] as const
            ).map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={phase === 'playing'}
                  onClick={() => setCategory(c.id)}
                  className={`relative min-h-[38px] py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{c.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--rx-accent)] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {phase === 'lobby' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-emerald-500/[0.08] p-3">
                <div className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wider">
                  Easy
                </div>
                <div className="font-mono text-sm font-bold text-white mt-1">
                  {roundTierSummary.easy} × 15 XP
                </div>
                <div className="text-[10px] text-[var(--rx-text-muted)] mt-0.5">
                  {roundTierSummary.easy * 15} XP total
                </div>
              </div>
              <div className="rounded-xl bg-sky-500/[0.08] p-3">
                <div className="text-[10px] font-semibold text-sky-300 uppercase tracking-wider">
                  Medium
                </div>
                <div className="font-mono text-sm font-bold text-white mt-1">
                  {roundTierSummary.medium} × 15 XP
                </div>
                <div className="text-[10px] text-[var(--rx-text-muted)] mt-0.5">
                  {roundTierSummary.medium * 15} XP total
                </div>
              </div>
              <div className="rounded-xl bg-amber-500/[0.08] p-3">
                <div className="text-[10px] font-semibold text-amber-300 uppercase tracking-wider">
                  Boss (15s)
                </div>
                <div className="font-mono text-sm font-bold text-white mt-1">
                  {roundTierSummary.hard} × 40 XP
                </div>
                <div className="text-[10px] text-[var(--rx-text-muted)] mt-0.5">
                  {roundTierSummary.hard * 40} XP total
                </div>
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="rounded-xl bg-amber-500/[0.08] px-3.5 py-3 text-xs text-amber-100 leading-relaxed">
                No watched or completed titles in this category match the lore bank yet. Log progress on watched anime, manga, or cinema entries (or switch to <strong>All</strong>) — unwatched shows are strictly excluded to avoid spoilers.
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-[var(--rx-text-muted)] px-1">
                <span>100% watched &amp; completed titles — zero unwatched spoilers</span>
                <span className="font-mono font-bold text-[var(--rx-accent-text)]">
                  {roundTierSummary.maxXp} XP Pool
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={alreadyPlayedToday || questions.length === 0}
              onClick={startRound}
              className="rx-pill-cta w-full min-h-[46px] rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-55"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {alreadyPlayedToday
                  ? `Daily Run Completed (${xpToday}/100 XP)`
                  : questions.length === 0
                  ? 'Watch or Complete Titles to Unlock'
                  : `Start ${questions.length}-Question Challenge (${todayKey})`}
              </span>
            </button>
          </div>
        )}

        {phase === 'playing' && currentQ && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-bold">
                  Question {qIdx + 1} / {activeQuestions.length}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${tierBadgeClass(
                    currentQ.tier
                  )}`}
                >
                  {currentQ.tier} · +{currentQ.xpReward} XP
                </span>
                {roundStreak >= 2 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/20 text-orange-300 font-bold">
                    <Flame className="w-3 h-3" />
                    {roundStreak}x
                  </span>
                )}
              </div>
              <span className="font-mono font-bold text-[var(--rx-text)] tabular-nums">
                {xpEarned}/100 XP · {score} pts
              </span>
            </div>

            {currentQ.timedSeconds && timeLeft !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Timed Hard Lore Challenge
                  </span>
                  <span>{timeLeft}s</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--rx-border)] overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-1000"
                    style={{
                      width: `${Math.round((timeLeft / currentQ.timedSeconds) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="pt-1 space-y-1">
              {currentQ.subtitle && (
                <div className="text-[11px] font-medium text-[var(--rx-text-muted)]">
                  {currentQ.subtitle}
                </div>
              )}
              <h3 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] leading-snug">
                {currentQ.prompt}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQ.options.map((opt, i) => {
                const answered = selectedOpt !== null || timedOut;
                const isCorrect = i === currentQ.correctIndex;
                const isChosen = selectedOpt === i;
                let styleClass =
                  'bg-white/[0.04] border-white/[0.08] text-[var(--rx-text)] hover:border-[var(--rx-accent)]';
                if (answered) {
                  if (isCorrect) {
                    styleClass = 'bg-emerald-500/20 border-emerald-400 text-emerald-200';
                  } else if (isChosen) {
                    styleClass = 'bg-rose-500/20 border-rose-400 text-rose-200';
                  } else {
                    styleClass =
                      'bg-white/[0.025] border-white/[0.06] text-[var(--rx-text-muted)] opacity-60';
                  }
                }
                return (
                  <button
                    key={`${currentQ.id}-${i}`}
                    type="button"
                    disabled={answered}
                    onClick={() => handleChooseOption(i)}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${styleClass}`}
                  >
                    <span className="line-clamp-3">
                      <span className="font-mono opacity-70 mr-1.5">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      {opt}
                    </span>
                    {answered && isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    {answered && isChosen && !isCorrect && (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {(selectedOpt !== null || timedOut) && (
              <div className="rounded-xl bg-white/[0.04] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--rx-text-muted)]">
                  {timedOut ? 'Time ran out! ' : ''}
                  {currentQ.explanation}
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleNext()}
                  className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white shrink-0 disabled:opacity-60"
                >
                  {qIdx + 1 < activeQuestions.length ? 'Next Question' : 'Finish & Claim XP'}
                </button>
              </div>
            )}
          </div>
        )}

        {phase === 'summary' && (
          <div className="pt-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[var(--rx-text)]">
                Arena Complete!
              </h3>
              <p className="text-xs text-[var(--rx-text-muted)] mt-1">
                You answered {correctCount} of {activeQuestions.length} lore questions correctly
                {submitting || saveStatus === 'saving'
                  ? ' · Saving squad high score...'
                  : saveStatus === 'error'
                  ? ' · Could not sync high score'
                  : ' · Saved to Squad High Scores'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto">
              <div className="rounded-xl bg-white/[0.04] p-3">
                <div className="text-[11px] text-[var(--rx-text-muted)]">Arena Score</div>
                <div className="font-mono text-lg font-bold text-[var(--rx-text)]">{score}</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-3">
                <div className="text-[11px] text-[var(--rx-text-muted)]">XP Earned</div>
                <div className="font-mono text-lg font-bold text-emerald-400">
                  +{xpEarned} / 100
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
              {(['Easy', 'Medium', 'Hard'] as QuestionTier[]).map((tier) => (
                <div
                  key={tier}
                  className="rounded-xl bg-white/[0.04] p-2.5 text-center"
                >
                  <div className="text-[10px] font-semibold text-[var(--rx-text-muted)] uppercase">
                    {tier}
                  </div>
                  <div className="font-mono text-xs font-bold text-[var(--rx-text)] mt-0.5">
                    {tierBreakdown[tier].correct}/{tierBreakdown[tier].total}
                  </div>
                  <div className="font-mono text-[11px] text-emerald-400">
                    +{tierBreakdown[tier].xp} XP
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPhase('lobby')}
              className="min-h-[42px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Back to Lobby</span>
            </button>
          </div>
        )}
      </div>

      {/* Today's Squad High Scores Leaderboard */}
      <div className="lg:col-span-5 lg:border-l lg:border-white/[0.06] lg:pl-6 space-y-2">
        <div className="pb-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)]">
              Today&apos;s Squad High Scores
            </h3>
            <p className="text-[11px] text-[var(--rx-text-muted)]">{todayKey}</p>
          </div>
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
        </div>

        {todaysScores.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[var(--rx-text-muted)] space-y-1.5">
            <Award className="w-6 h-6 text-[var(--rx-accent-bright)] mx-auto" />
            <p>No squad runs recorded today yet. Be the first on the board!</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {todaysScores.map((entry, idx) => (
              <div
                key={entry.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-xs font-bold w-5 text-center shrink-0 ${
                      idx === 0
                        ? 'text-amber-400'
                        : idx === 1
                        ? 'text-slate-300'
                        : idx === 2
                        ? 'text-amber-600'
                        : 'text-[var(--rx-text-muted)]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  {entry.photoURL ? (
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="shrink-0"
                    >
                      <img
                        src={entry.photoURL}
                        alt={entry.displayName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-[var(--rx-border)]"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="w-8 h-8 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0"
                    >
                      {entry.displayName.charAt(0).toUpperCase()}
                    </button>
                  )}
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openPublicProfile(entry.uid)}
                      className="text-xs font-semibold text-[var(--rx-text)] hover:text-[var(--rx-accent-text)] truncate block text-left"
                    >
                      {entry.displayName}
                    </button>
                    <div className="text-[10px] text-[var(--rx-text-muted)]">
                      {entry.correctCount}/{entry.totalQuestions} · {entry.category} · +{entry.xpEarned} XP
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[var(--rx-accent-text)] tabular-nums shrink-0">
                  {entry.score}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
