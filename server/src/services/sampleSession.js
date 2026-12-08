import crypto from 'node:crypto';

/**
 * Generates an authentic AKTU / UGC NET CS sample study session
 * containing MCQs (with code blocks & tables) and Subjective questions.
 */
export function createSampleSession() {
  const sessionId = `sample-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const rawQuestions = [
    {
      type: 'MCQ',
      topicTag: 'Data Structures & Algorithms',
      difficulty: 'Medium',
      questionText: `What is the time complexity of the following C function in terms of \`n\`?

\`\`\`c
int mystery(int n) {
    int count = 0;
    for (int i = n / 2; i <= n; i++) {
        for (int j = 1; j <= n; j = j * 2) {
            count++;
        }
    }
    return count;
}
\`\`\``,
      options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log² n)'],
      correctOptionIndex: 1,
      shortExplanation:
        'The outer loop runs from `n/2` to `n`, which is `Θ(n)` iterations. The inner loop doubles `j` on each step (`1, 2, 4, ..., n`), executing `Θ(log n)` times per outer iteration. Multiplying them gives **O(n log n)**.',
      modelAnswer: '',
      rubricPoints: [],
    },
    {
      type: 'MCQ',
      topicTag: 'Operating Systems',
      difficulty: 'Medium',
      questionText:
        'Consider 3 processes sharing 4 instances of the same resource type. Each process needs a maximum of 2 instances. Which of the following statements is true regarding deadlock?',
      options: [
        'Deadlock can never occur because minimum resources needed to guarantee deadlock-freedom is 4',
        'Deadlock will always occur when all processes request 2 resources simultaneously',
        'Deadlock may occur only if circular wait is broken',
        'At least 5 resource instances are required to avoid deadlock',
      ],
      correctOptionIndex: 0,
      shortExplanation:
        'Using the Pigeonhole Principle for deadlock avoidance: `R >= P × (M - 1) + 1`. Here `P = 3` and `M = 2`, so `3 × (2 - 1) + 1 = 4` instances guarantee at least one process gets its maximum of 2 instances and finishes, preventing deadlock.',
      modelAnswer: '',
      rubricPoints: [],
    },
    {
      type: 'MCQ',
      topicTag: 'DBMS & SQL',
      difficulty: 'Hard',
      questionText:
        'A relation `R(A, B, C, D, E)` has functional dependencies `F = { A → BC, CD → E, B → D, E → A }`. Which of the following is NOT a candidate key of `R`?',
      options: ['A', 'E', 'BC', 'CD'],
      correctOptionIndex: 2,
      shortExplanation:
        'Compute attribute closures: `A+ = {A,B,C,D,E}`, `E+ = {E,A,B,C,D}`, and `(CD)+ = {C,D,E,A,B}` — so `A`, `E`, and `CD` are candidate keys. However, `(BC)+ = {B,C,D}` which cannot derive `A` or `E`, so `BC` is not a candidate key.',
      modelAnswer: '',
      rubricPoints: [],
    },
    {
      type: 'MCQ',
      topicTag: 'Theory of Computation',
      difficulty: 'Easy',
      questionText:
        'Which of the following languages over `{a, b}` is **NOT** regular?',
      options: [
        'L₁ = { w | w has an even number of a\'s }',
        'L₂ = { aⁿ bᵐ | n >= 0, m >= 0 }',
        'L₃ = { aⁿ bⁿ | n >= 0 }',
        'L₄ = { w | w ends with "abb" }',
      ],
      correctOptionIndex: 2,
      shortExplanation:
        '`L₃ = { aⁿ bⁿ | n >= 0 }` requires unbounded counting to match the exact number of `a`s and `b`s, which cannot be done with finite memory (DFA). It is Context-Free, not Regular.',
      modelAnswer: '',
      rubricPoints: [],
    },
    {
      type: 'SUBJECTIVE',
      topicTag: 'Operating Systems',
      difficulty: 'Medium',
      questionText:
        'Explain **Belady\'s Anomaly** in page replacement algorithms. Compare FIFO, Optimal, and LRU page replacement with respect to the **stack property**.',
      options: [],
      correctOptionIndex: -1,
      shortExplanation: '',
      modelAnswer: `### Belady's Anomaly
**Belady's Anomaly** is the counter-intuitive phenomenon where increasing the number of allocated physical page frames results in an **increase** in the number of page faults for certain memory reference strings.

### Comparison via the Stack Property
1. **FIFO (First-In, First-Out):** Suffers from Belady's Anomaly because it does **not** satisfy the stack (inclusion) property — the set of pages in memory with \`m\` frames is not necessarily a subset of the pages in memory with \`m + 1\` frames.
2. **LRU (Least Recently Used):** A **stack algorithm**. At any reference, the \`m\` most recently used pages are always a subset of the \`m + 1\` most recently used pages, so increasing frames never increases page faults.
3. **Optimal (OPT / Belady's MIN):** Also satisfies the **stack property** and achieves the theoretical minimum page fault rate, though it requires future knowledge of the reference string.`,
      rubricPoints: [
        'Accurate definition of Belady\'s Anomaly (more frames leading to more page faults)',
        'Explanation of the stack / inclusion property',
        'Correct identification that FIFO suffers from the anomaly while LRU and Optimal do not',
        'Brief intuition or example showing why stack algorithms are anomaly-free',
      ],
    },
  ];

  const questions = rawQuestions.map((q, idx) => ({
    ...q,
    id: `${sessionId}-q-${idx + 1}`,
  }));

  return {
    id: sessionId,
    title: 'UGC NET & AKTU CS Core Mixed Practice',
    fileName: 'Sample_CS_Core_PYQ.pdf',
    documentType: 'MCQ_PAPER',
    detectedTopics: [
      'Data Structures & Algorithms',
      'Operating Systems',
      'DBMS & SQL',
      'Theory of Computation',
    ],
    summary:
      'Curated sample session covering loop complexity, deadlock avoidance, BCNF/candidate keys, regular languages, and Belady\'s Anomaly.',
    questions,
    createdAt: now,
    updatedAt: now,
  };
}
