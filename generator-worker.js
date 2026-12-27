// Generates puzzles in the background so the screen stays responsive.
import { generatePuzzle } from './generator.js';

self.addEventListener('message', ({ data }) => {
  try {
    self.postMessage({ puzzle: generatePuzzle(data.difficulty) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
