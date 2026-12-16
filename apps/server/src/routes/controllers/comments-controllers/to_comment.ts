import type { GithubReviewComment } from '../../../types/github';

// The shape the web app gets for one line comment
export function toComment(comment: GithubReviewComment) {
  return {
    id: comment.id,
    inReplyTo: comment.in_reply_to_id ?? null,
    path: comment.path,
    line: comment.line,
    side: comment.side,
    body: comment.body,
    author: {
      // GitHub sends null for deleted accounts
      login: comment.user?.login ?? 'ghost',
      avatar: comment.user?.avatar_url ?? null,
    },
    createdAt: comment.created_at,
    url: comment.html_url,
  };
}
