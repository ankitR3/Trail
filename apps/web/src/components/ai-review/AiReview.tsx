'use client';

import { api_routes } from '@/src/backend/api/api_routes';
import ReviewCard from '@/src/components/ai-review/ReviewCard';
import { useAiReview } from '@/src/hooks/useAiReview';

type AiReviewProps = {
  owner: string;
  repo: string;
  number: number;
  // Closed PRs can't be reviewed
  canStart: boolean;
};

// "AI review" card: the AI looks for problems in the PR's changes and lists what it found
export default function AiReview({ owner, repo, number, canStart }: AiReviewProps) {
  const state = useAiReview(api_routes.repos.aiReview(owner, repo, number));

  return (
    <ReviewCard
      state={state}
      title='AI review'
      intro='The AI reads the changes, looks for bugs, and double-checks what it finds. Nothing is posted to GitHub.'
      startLabel='Review with AI'
      againLabel='Review again'
      staleText='This pull request has new commits since this review. Review again to include them.'
      canStart={canStart}
    />
  );
}
