/**
 * Builds aggregated study stats, topic mastery breakdown, per-session metrics,
 * and the "Review Mistakes / Next Phase" queue from lowdb data.
 */
export function computeProgressSummary(dbData) {
  const sessions = dbData.sessions || [];
  const progressMap = dbData.progress || {};

  let totalQuestions = 0;
  let totalSolved = 0;
  let correctCount = 0;

  const topicStats = new Map();
  const reviewQueue = [];
  const sessionSummaries = [];

  for (const session of sessions) {
    const questions = session.questions || [];
    let sessionAttempted = 0;
    let sessionCorrect = 0;
    let sessionWrongOrBookmarked = 0;

    for (const q of questions) {
      totalQuestions += 1;
      const entry = progressMap[q.id];
      const topic = q.topicTag || 'General CS';

      if (!topicStats.has(topic)) {
        topicStats.set(topic, {
          topicTag: topic,
          total: 0,
          attempted: 0,
          correct: 0,
          accuracy: 0,
        });
      }
      const topicBucket = topicStats.get(topic);
      topicBucket.total += 1;

      const isAttempted = Boolean(entry?.isAttempted);
      const isCorrect = Boolean(entry?.isCorrect);
      const isBookmarked = Boolean(entry?.isBookmarked);

      if (isAttempted) {
        totalSolved += 1;
        sessionAttempted += 1;
        topicBucket.attempted += 1;
        if (isCorrect) {
          correctCount += 1;
          sessionCorrect += 1;
          topicBucket.correct += 1;
        }
      }

      if ((isAttempted && !isCorrect) || isBookmarked) {
        sessionWrongOrBookmarked += 1;
        reviewQueue.push({
          ...q,
          sessionId: session.id,
          sessionTitle: session.title,
          progress: entry || null,
        });
      }
    }

    const sessionTotal = questions.length;
    sessionSummaries.push({
      id: session.id,
      title: session.title,
      fileName: session.fileName,
      documentType: session.documentType,
      detectedTopics: session.detectedTopics || [],
      summary: session.summary || '',
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      totalQuestions: sessionTotal,
      attemptedCount: sessionAttempted,
      correctCount: sessionCorrect,
      weakCount: sessionWrongOrBookmarked,
      completionPct: sessionTotal > 0 ? Math.round((sessionAttempted / sessionTotal) * 100) : 0,
      accuracyPct: sessionAttempted > 0 ? Math.round((sessionCorrect / sessionAttempted) * 100) : 0,
    });
  }

  const topicBreakdown = Array.from(topicStats.values())
    .map((t) => ({
      ...t,
      accuracy: t.attempted > 0 ? Math.round((t.correct / t.attempted) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const accuracy = totalSolved > 0 ? Math.round((correctCount / totalSolved) * 100) : 0;

  return {
    totalQuestions,
    totalSolved,
    correctCount,
    accuracy,
    topicBreakdown,
    reviewQueue,
    sessionSummaries,
    attemptsByQuestionId: progressMap,
  };
}
