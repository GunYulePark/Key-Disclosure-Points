import {reviewPublicQuestion} from './public-interview-review';

self.addEventListener('message', (event: MessageEvent<{id: number; question: string}>) => {
  const {id, question} = event.data;
  try {
    const answer = reviewPublicQuestion(question, (step, scope) => self.postMessage({id, step, scope}));
    self.postMessage({id, answer});
  } catch {
    self.postMessage({id, failed: true});
  }
});
