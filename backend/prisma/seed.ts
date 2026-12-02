import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedQuestion {
  id: string;
  category: 'general' | 'tech' | 'sports';
  question: string;
  options: string[];
  correctIndex: number;
  rewardPoints: number;
}

const quizQuestions: SeedQuestion[] = [
  // General Knowledge (7)
  {
    id: 'q-general-01',
    category: 'general',
    question: 'Which planet in our solar system has the most moons?',
    options: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'],
    correctIndex: 1,
    rewardPoints: 15,
  },
  {
    id: 'q-general-02',
    category: 'general',
    question: 'What is the smallest country in the world by land area?',
    options: ['Monaco', 'San Marino', 'Vatican City', 'Liechtenstein'],
    correctIndex: 2,
    rewardPoints: 10,
  },
  {
    id: 'q-general-03',
    category: 'general',
    question: 'Which element has the chemical symbol "Au"?',
    options: ['Silver', 'Gold', 'Argon', 'Aluminum'],
    correctIndex: 1,
    rewardPoints: 10,
  },
  {
    id: 'q-general-04',
    category: 'general',
    question: 'In which city is the famous Sagrada Familia basilica located?',
    options: ['Madrid', 'Lisbon', 'Barcelona', 'Rome'],
    correctIndex: 2,
    rewardPoints: 10,
  },
  {
    id: 'q-general-05',
    category: 'general',
    question: 'How many hearts does an octopus have?',
    options: ['1', '2', '3', '4'],
    correctIndex: 2,
    rewardPoints: 15,
  },
  {
    id: 'q-general-06',
    category: 'general',
    question: 'Which ocean is the deepest on Earth?',
    options: ['Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean', 'Pacific Ocean'],
    correctIndex: 3,
    rewardPoints: 10,
  },
  {
    id: 'q-general-07',
    category: 'general',
    question: 'What is the only mammal capable of true sustained flight?',
    options: ['Flying Squirrel', 'Bat', 'Sugar Glider', 'Colugo'],
    correctIndex: 1,
    rewardPoints: 10,
  },

  // Tech (7)
  {
    id: 'q-tech-01',
    category: 'tech',
    question: 'What does "HTTP" stand for?',
    options: [
      'HyperText Transfer Protocol',
      'High Transmission Text Program',
      'Hyperlink Tracking Transport Process',
      'Host Terminal Transfer Protocol',
    ],
    correctIndex: 0,
    rewardPoints: 10,
  },
  {
    id: 'q-tech-02',
    category: 'tech',
    question: 'Which programming language was created by Brendan Eich in just 10 days in 1995?',
    options: ['Python', 'Java', 'JavaScript', 'Ruby'],
    correctIndex: 2,
    rewardPoints: 15,
  },
  {
    id: 'q-tech-03',
    category: 'tech',
    question: 'In Git, which command creates a new branch and switches to it immediately?',
    options: ['git branch -m', 'git checkout -b', 'git merge -c', 'git init -b'],
    correctIndex: 1,
    rewardPoints: 15,
  },
  {
    id: 'q-tech-04',
    category: 'tech',
    question: 'Which HTTP status code indicates "Too Many Requests" (rate limiting)?',
    options: ['403', '409', '422', '429'],
    correctIndex: 3,
    rewardPoints: 20,
  },
  {
    id: 'q-tech-05',
    category: 'tech',
    question: 'What data structure follows the Last-In, First-Out (LIFO) principle?',
    options: ['Queue', 'Stack', 'Linked List', 'Hash Map'],
    correctIndex: 1,
    rewardPoints: 10,
  },
  {
    id: 'q-tech-06',
    category: 'tech',
    question: 'Which company originally developed TypeScript?',
    options: ['Google', 'Meta', 'Microsoft', 'JetBrains'],
    correctIndex: 2,
    rewardPoints: 10,
  },
  {
    id: 'q-tech-07',
    category: 'tech',
    question: 'What does the "S" in "HTTPS" stand for?',
    options: ['Simple', 'Standard', 'Secure', 'Socket'],
    correctIndex: 2,
    rewardPoints: 10,
  },

  // Sports (6)
  {
    id: 'q-sports-01',
    category: 'sports',
    question: 'Which country won the 2022 FIFA World Cup in Qatar?',
    options: ['France', 'Brazil', 'Argentina', 'Croatia'],
    correctIndex: 2,
    rewardPoints: 10,
  },
  {
    id: 'q-sports-02',
    category: 'sports',
    question: 'How many players from one team are on a standard basketball court at the same time?',
    options: ['5', '6', '7', '11'],
    correctIndex: 0,
    rewardPoints: 10,
  },
  {
    id: 'q-sports-03',
    category: 'sports',
    question: 'In tennis, what is the term for a score of 40–40?',
    options: ['Advantage', 'Deuce', 'Love', 'Match Point'],
    correctIndex: 1,
    rewardPoints: 10,
  },
  {
    id: 'q-sports-04',
    category: 'sports',
    question: 'Which NBA player holds the all-time career points record?',
    options: ['Kareem Abdul-Jabbar', 'Michael Jordan', 'LeBron James', 'Kobe Bryant'],
    correctIndex: 2,
    rewardPoints: 15,
  },
  {
    id: 'q-sports-05',
    category: 'sports',
    question: 'How long is an official Olympic marathon?',
    options: ['26.2 miles (42.195 km)', '24.0 miles (38.6 km)', '30.0 miles (48.3 km)', '21.1 miles (34.0 km)'],
    correctIndex: 0,
    rewardPoints: 15,
  },
  {
    id: 'q-sports-06',
    category: 'sports',
    question: 'Which sport uses the terms "albatross", "eagle", and "birdie"?',
    options: ['Badminton', 'Golf', 'Cricket', 'Archery'],
    correctIndex: 1,
    rewardPoints: 10,
  },
];

async function main() {
  console.log(`Seeding ${quizQuestions.length} quiz questions...`);

  for (const q of quizQuestions) {
    await prisma.quizQuestion.upsert({
      where: { id: q.id },
      update: {
        category: q.category,
        question: q.question,
        optionsJson: JSON.stringify(q.options),
        correctIndex: q.correctIndex,
        rewardPoints: q.rewardPoints,
      },
      create: {
        id: q.id,
        category: q.category,
        question: q.question,
        optionsJson: JSON.stringify(q.options),
        correctIndex: q.correctIndex,
        rewardPoints: q.rewardPoints,
      },
    });
  }

  const total = await prisma.quizQuestion.count();
  console.log(`Seed complete. Total QuizQuestion records: ${total}`);
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
