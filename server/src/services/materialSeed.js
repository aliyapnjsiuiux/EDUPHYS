import { learningTopics } from '../../../shared/learningContent.js';
import db from '../db.js';

export async function seedLearningMaterials() {
  for (const [index, topic] of Object.values(learningTopics).entries()) {
    const learningData = JSON.stringify(topic);
    const [existing] = await db.execute(
      'SELECT id FROM materials WHERE title=? AND topic=? AND created_by IS NULL ORDER BY id LIMIT 1',
      [topic.canonicalTitle, topic.topic],
    );
    if (existing.length) {
      await db.execute(
        'UPDATE materials SET learning_data=? WHERE id=? AND learning_data IS NULL',
        [learningData, existing[0].id],
      );
      continue;
    }

    await db.execute(
      'INSERT INTO materials(title,topic,content,status,sort_order,learning_data,created_by) VALUES(?,?,?,\'terbit\',?,?,NULL)',
      [topic.canonicalTitle, topic.topic, topic.intro, index + 1, learningData],
    );
  }
}
