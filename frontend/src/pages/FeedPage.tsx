import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Heart,
  Send,
  MessageCircle,
  Image as ImageIcon,
  ChevronRight,
  Sparkles,
  Plus,
  X
} from 'lucide-react';
import { useRef } from 'react';
import { api } from '../lib/api';
import { Post, CanConnectPerson } from '../types';
import { formatDate } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import confetti from 'canvas-confetti';
import { CanConnectDrawer } from '../components/ui/CanConnectDrawer';
import { ProfilePreviewModal } from '../components/ui/ProfilePreviewModal';
import { WarmIntroModal } from '../components/ui/WarmIntroModal';
import { Avatar } from '../components/ui/Avatar';
import { SharedContactModal } from '../components/ui/SharedContactModal';

// Feature flags for networking card UI
const SHOW_REACTIONS = false;
const SHOW_THREAD_CONVERSATION = false;

// Centralized Intent -> Response Action Mapping
export const NETWORKING_INTENT_ACTIONS = {
  WANTS_TO_MEET: {
    intentKey: 'WANTS_TO_MEET' as const,
    intentBadgeIcon: '🤝',
    intentLabel: 'wants to meet',
    badgeStyle: 'bg-blue-700 text-white',
    responseAction: () => 'Connect',
    responseType: 'CAN_CONNECT',
    respondedText: '✓ Introduction offer sent',
    responseBtnStyle: 'bg-slate-950 hover:bg-black text-white font-bold shadow-xs',
    respondedBtnStyle: 'bg-black text-white font-bold border border-black',
    ownerSummaryText: (count: number) =>
      `${count} ${count === 1 ? 'person can' : 'people can'} help you connect`,
    ownerDrawerTitle: (target: string) => `People who can help you reach ${target}`,
    ownerDrawerSubtitle: 'People who responded to your networking request.',
  },
  CAN_CONNECT: {
    intentKey: 'CAN_CONNECT' as const,
    intentBadgeIcon: '🌟',
    intentLabel: 'can connect',
    badgeStyle: 'bg-emerald-600 text-white',
    responseAction: () => 'Request for connection',
    responseType: 'WANTS_TO_MEET',
    respondedText: '✓ Meeting interest sent',
    responseBtnStyle: 'bg-slate-950 hover:bg-black text-white font-bold shadow-xs',
    respondedBtnStyle: 'bg-black text-white font-bold border border-black',
    ownerSummaryText: (count: number, target: string) =>
      `${count} ${count === 1 ? 'person wants' : 'people want'} to meet ${target}`,
    ownerDrawerTitle: (target: string) => `People who want to meet ${target}`,
    ownerDrawerSubtitle: 'People who responded to your networking availability.',
  },
} as const;

// Emoji Reaction Map
const EMOJI_OPTIONS = [
  { emoji: '❤️', label: 'Like' },
  { emoji: '👍', label: 'Helpful' },
  { emoji: '😂', label: 'Funny' },
  { emoji: '😍', label: 'Love' },
  { emoji: '😮', label: 'Wow' },
  { emoji: '🙌', label: 'Celebrate' },
];

export interface ReplyItem {
  userId: number;
  id: string;
  authorName: string;
  authorAvatar?: string | null;
  replyType: 'wants to meet to' | 'can connect' | 'can connect to' | 'CAN_CONNECT' | 'WANTS_TO_MEET';
  targetPerson: string;
  content?: string | null;
  timeAgo: string;
  likesCount: number;
}

function getReplyIntent(replyType: ReplyItem['replyType']) {
  return replyType === 'CAN_CONNECT' || replyType === 'can connect' || replyType === 'can connect to'
    ? 'CAN_CONNECT'
    : 'WANTS_TO_MEET';
}

export const FeedPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const personal = searchParams.get('view') === 'personal';
  const [postType, setPostType] = useState<'wants to meet' | 'can connect you to'>('wants to meet');
  const [content, setContent] = useState('');
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isComposerOpen, setIsComposerOpen] = useState(false);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const composerCardRef = useRef<HTMLDivElement | null>(null);

  const handleOpenPostFeature = () => {
    setIsComposerOpen((prev) => {
      const nextState = !prev;
      if (nextState) {
        setTimeout(() => {
          composerCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          composerRef.current?.focus();
        }, 150);
      }
      return nextState;
    });
  };

  // Can Connect Drawer state
  const [sharedContactPost, setSharedContactPost] = useState<{ id: number; sharedBy: string } | null>(null);
  const [canConnectDrawerPost, setCanConnectDrawerPost] = useState<{
    id: number;
    targetName: string;
    isOwner: boolean;
    intentKey: 'WANTS_TO_MEET' | 'CAN_CONNECT';
  } | null>(null);

  // Profile Preview Modal state
  const [previewPerson, setPreviewPerson] = useState<CanConnectPerson | null>(null);

  // Warm Intro Modal state
  const [warmIntroUser, setWarmIntroUser] = useState<any | null>(null);

  // Interactive Reaction & Reply UI States
  const [activeReactionPicker, setActiveReactionPicker] = useState<number | null>(null);
  const [postReactions, setPostReactions] = useState<
    Record<number, { userReaction?: string; counts: Record<string, number>; total: number }>
  >({});

  const [activeReplyPostId, setActiveReplyPostId] = useState<number | null>(null);
  const [expandedThreadPostId, setExpandedThreadPostId] = useState<number | null>(null);

  // Reply Composer Form State per post
  const [replyTypeInputs, setReplyTypeInputs] = useState<Record<number, 'wants to meet to' | 'can connect' | 'can connect to'>>({});
  const [replyTargetInputs, setReplyTargetInputs] = useState<Record<number, string>>({});
  const [replyContentInputs, setReplyContentInputs] = useState<Record<number, string>>({});

  // Persisted Thread Conversations per post (synced via backend database API)
  const [postReplies, setPostReplies] = useState<Record<number, ReplyItem[]>>({});

  const { data: posts = [], isLoading, isError } = useQuery<Post[]>({
    queryKey: ['feed', personal ? 'personal' : 'home', user?.userId],
    queryFn: () => api.get<Post[]>(personal ? '/feed?view=personal' : '/feed'),
    enabled: Boolean(user?.userId),
  });

  // Fetch replies from API for posts
  const fetchRepliesForPost = async (postId: number) => {
    try {
      const res = await api.get<any[]>(`/feed/${postId}/replies`);
      if (Array.isArray(res)) {
        const formatted: ReplyItem[] = res.map((r) => ({
          id: String(r.reply_id),
          userId: Number(r.user_id),
          authorName: r.author_name,
          authorAvatar: r.author_avatar,
          replyType: r.reply_type || 'wants to meet to',
          targetPerson: r.target_person || '',
          content: r.content || null,
          timeAgo: formatDate(r.created_at, 'relative'),
          likesCount: 0,
        }));
        setPostReplies((prev) => ({ ...prev, [postId]: formatted }));
      }
    } catch (err) {
      console.warn('Failed to fetch post replies:', err);
    }
  };

  // Pre-load replies for posts when feed loads
  useEffect(() => {
    if (posts && posts.length > 0) {
      posts.forEach((p) => {
        fetchRepliesForPost(p.post_id);
      });
    }
  }, [posts]);

  const createPostMutation = useMutation({
    mutationFn: (newContent: string) => {
      const fullText = `[${postType}] ${newContent.trim()}`;
      return api.post('/feed', { content: fullText, tags: null });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      setContent('');
      setIsComposerOpen(false);
      confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    },
  });

  const handleSelectReaction = (postId: number, selectedEmoji: string) => {
    setPostReactions((prev) => {
      const existing = prev[postId] || { counts: {}, total: 0 };
      const currentEmoji = existing.userReaction;
      const updatedCounts = { ...existing.counts };

      if (currentEmoji) {
        updatedCounts[currentEmoji] = Math.max(0, (updatedCounts[currentEmoji] || 1) - 1);
        if (updatedCounts[currentEmoji] === 0) delete updatedCounts[currentEmoji];
      }

      if (currentEmoji === selectedEmoji) {
        return {
          ...prev,
          [postId]: {
            userReaction: undefined,
            counts: updatedCounts,
            total: Math.max(0, existing.total - 1),
          },
        };
      } else {
        updatedCounts[selectedEmoji] = (updatedCounts[selectedEmoji] || 0) + 1;
        return {
          ...prev,
          [postId]: {
            userReaction: selectedEmoji,
            counts: updatedCounts,
            total: currentEmoji ? existing.total : existing.total + 1,
          },
        };
      }
    });

    setActiveReactionPicker(null);
  };

  const handleRespondToPost = async (postId: number, targetPerson: string, responseType: string) => {
    try {
      await api.post(`/feed/${postId}/reply`, {
        replyType: responseType,
        targetPerson,
      });
      await fetchRepliesForPost(postId);
      void queryClient.invalidateQueries({ queryKey: ['feed', 'personal'] });

      confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    } catch (err) {
      console.error('Failed to respond to post:', err);
    }
  };

  const handleAddThreadReply = async (postId: number, defaultTargetName: string, defaultReplyType: 'wants to meet to' | 'can connect' | 'can connect to') => {
    const selectedReplyType = replyTypeInputs[postId] || defaultReplyType;
    const targetPersonName = (replyTargetInputs[postId] || defaultTargetName || 'Sanjeev Sarma').trim();
    const commentText = (replyContentInputs[postId] || '').trim();

    try {
      await api.post(`/feed/${postId}/reply`, {
        replyType: selectedReplyType,
        targetPerson: targetPersonName,
        content: commentText || null,
      });

      await fetchRepliesForPost(postId);
      void queryClient.invalidateQueries({ queryKey: ['feed', 'personal'] });

      setReplyContentInputs((prev) => ({ ...prev, [postId]: '' }));
      setExpandedThreadPostId(postId);
      setActiveReplyPostId(null);
      confetti({ particleCount: 25, spread: 40, origin: { y: 0.8 } });
    } catch (err) {
      console.error('Failed to post reply to backend:', err);
    }
  };

  // Logged-in user role & company subtitle
  const userSubtitle =
    profile?.headline ||
    (profile?.job_title && profile?.company
      ? `${profile.job_title} at ${profile.company}`
      : profile?.job_title || profile?.company || 'Employee at Osmos Multimedia Pvt Ltd');

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-12">
      <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <nav aria-label="Feed views" className="flex min-w-0 flex-1 gap-1 rounded-xl bg-slate-100 p-1 sm:flex-none">
            {[
              { label: 'Generic Feed', to: '/feed', active: !personal },
              { label: 'Personal Feed', to: '/feed?view=personal', active: personal },
            ].map(({ label, to, active }) => (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-center text-xs font-semibold transition-colors max-[359px]:text-2xs sm:px-3 ${
                  active ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={handleOpenPostFeature}
            aria-label={isComposerOpen ? 'Close composer' : 'Create post'}
            aria-expanded={isComposerOpen}
            className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-2xl shadow-md transition-all active:scale-95 ${
              isComposerOpen
                ? 'bg-slate-700 hover:bg-slate-800 text-white shadow-slate-700/20'
                : 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand-600/20'
            }`}
          >
            {isComposerOpen ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {personal ? 'Posts you responded to, and your posts that others responded to' : 'Share networking requirements, updates, and community connections'}
        </p>
      </div>

      {/* Share Networking Requirement & Update Composer */}
      {isComposerOpen && (
        <div ref={composerCardRef} className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-card space-y-4">
          {/* Profile Pic, Name, Role & Company Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar
                src={user?.avatarUrl || profile?.avatar_url}
                name={user?.displayName}
                onClick={() => navigate('/profile')}
                className="w-11 h-11 rounded-full ring-2 ring-slate-200 hover:ring-brand-500 transition-all cursor-pointer shrink-0"
                title="View Profile"
              />
              <div className="flex-1 min-w-0">
                <h3
                  onClick={() => navigate('/profile')}
                  className="text-sm font-bold text-slate-900 hover:text-brand-600 cursor-pointer transition-colors leading-tight"
                >
                  {user?.displayName || 'Abhishek Tiwari'}
                </h3>
                <p className="text-xs text-slate-500 font-medium truncate mt-0.5">{userSubtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              title="Close composer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {/* Dropdown Options */}
            <div className="flex items-center gap-2">
              <label htmlFor="requirement-type" className="text-xs font-bold text-slate-700 shrink-0">
                Type:
              </label>
              <select
                id="requirement-type"
                value={postType}
                onChange={(e) => setPostType(e.target.value as 'wants to meet' | 'can connect you to')}
                className={`text-xs font-bold px-3 py-2 border rounded-xl focus:outline-hidden cursor-pointer transition-colors ${
                  postType === 'can connect you to'
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-blue-800 text-white border-blue-900'
                }`}
              >
                <option value="wants to meet" className="bg-white text-slate-900">🤝 I Want To Meet</option>
                <option value="can connect you to" className="bg-white text-slate-900">🤝 Can Connect</option>
              </select>
            </div>

            {/* Text Area for Typing */}
            <textarea
              ref={composerRef}
              rows={3}
              placeholder="Name, Role, Industry — Share details of your requirement or connection..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full text-xs p-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-hidden font-medium leading-relaxed text-slate-900 resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <span className="flex items-center gap-1 hover:text-slate-600 cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5" /> Photo
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="px-3.5 py-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => createPostMutation.mutate(content)}
                disabled={!content.trim() || createPostMutation.isPending}
                className="px-5 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post Update</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Posts Stream */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-slate-200 rounded-3xl" />
          ))}
        </div>
      ) : isError ? (
        <p role="alert" className="rounded-3xl bg-white p-8 text-center text-sm text-slate-600">
          Could not load the feed. Please try again.
        </p>
      ) : posts.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8 space-y-2">
          <h3 className="text-base font-bold text-slate-800">No posts in feed</h3>
          <p className="text-xs text-slate-500">
            {personal ? 'Respond to a post in Generic Feed, or wait for someone to respond to yours, to see it here.' : 'No posts from other members yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isWantToMeet =
              post.content.startsWith('[wants to meet]') || post.content.startsWith('[I want to meet]');
            const originalIntentKey = isWantToMeet ? 'WANTS_TO_MEET' : 'CAN_CONNECT';
            const intentConfig = NETWORKING_INTENT_ACTIONS[originalIntentKey];

            const details = post.content
              .replace('[wants to meet]', '')
              .replace('[I want to meet]', '')
              .replace('[can connect you to]', '')
              .replace('[I can connect You to]', '')
              .replace('[I can introduce]', '')
              .trim();

            const authorRoleTitle =
              post.author_title && !['SansNetwork Member', 'SansNetwork Network Member'].includes(post.author_title)
                ? post.author_title
                : userSubtitle;

            const targetPersonInPost = details.split('\n')[0].split(',')[0].trim() || 'Target Connection';

            const isOwnPost = Number(user?.userId) === Number(post.user_id);
            const replies: ReplyItem[] = postReplies[post.post_id] || [];
            const viewerReply = replies.find((reply) => Number(user?.userId) === reply.userId);
            const userHasResponded = Boolean(viewerReply);
            const displayedReply = personal && !isOwnPost ? viewerReply : undefined;
            const displayIntent = displayedReply
              ? NETWORKING_INTENT_ACTIONS[getReplyIntent(displayedReply.replyType)]
              : intentConfig;
            const displayAuthor = personal && (isOwnPost || displayedReply) ? 'You' : post.author_name;
            const replyTarget = displayedReply?.targetPerson.trim() || targetPersonInPost;
            const displayLabel = displayedReply
              ? displayIntent.intentKey === 'CAN_CONNECT' ? 'offered to connect' : 'asked'
              : personal && isOwnPost
                ? isWantToMeet ? 'want to meet' : 'can connect'
                : intentConfig.intentLabel;
            // A shared public connection: its name is bold and opens the connection's details.
            const sharedContactName = post.contact_id ? details.split(',')[0] : '';
            const postDetails = sharedContactName ? (
              <>
                <button
                  type="button"
                  onClick={() => setSharedContactPost({ id: post.post_id, sharedBy: post.author_name })}
                  className="font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-600 hover:decoration-blue-600 transition-colors"
                >
                  {sharedContactName}
                </button>
                {details.slice(sharedContactName.length)}
              </>
            ) : details;
            const displayDetails = !displayedReply ? postDetails : displayIntent.intentKey === 'CAN_CONNECT' ? (
              <><strong>{post.author_name}</strong> to <strong>{replyTarget}</strong>.</>
            ) : (
              <><strong>{post.author_name}</strong> to connect you to <strong>{replyTarget}</strong>.</>
            );

            const requestButton = !isOwnPost && (
              <button
                type="button"
                disabled={userHasResponded}
                onClick={() => handleRespondToPost(post.post_id, targetPersonInPost, intentConfig.responseType)}
                className={`shrink-0 rounded-full px-5 py-2.5 text-sm max-w-full whitespace-normal transition-colors ${
                  userHasResponded ? intentConfig.respondedBtnStyle : intentConfig.responseBtnStyle
                }`}
              >
                {userHasResponded ? intentConfig.respondedText : intentConfig.responseAction()}
              </button>
            );

            const reactions = postReactions[post.post_id] || {
              counts: {},
              total: post.likes_count || 0,
            };
            const topEmojis = Object.keys(reactions.counts);

            return (
              <div
                key={post.post_id}
                className="bg-white p-6 sm:p-8 rounded-[2rem] border border-slate-100 shadow-[0_8px_30px_rgba(15,23,42,0.06)] hover:shadow-[0_12px_40px_rgba(15,23,42,0.09)] transition-all space-y-4 relative"
              >
                {/* Post sentence: author, blue underlined intent, details */}
                <p className="text-base sm:text-lg text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  <span
                    onClick={() => navigate('/profile')}
                    className="font-bold text-slate-900 cursor-pointer hover:text-brand-600 transition-colors"
                  >
                    {displayAuthor}
                  </span>{' '}
                  <span className={`inline-block rounded-md px-2.5 py-0.5 align-middle text-sm font-semibold ${
                    displayIntent.intentKey === 'CAN_CONNECT' ? 'bg-blue-100 text-blue-700' : 'bg-blue-600 text-white'
                  }`}>
                    {displayLabel}
                  </span>{' '}
                  {displayDetails}
                </p>

                {displayedReply && (
                  <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                    <p className="font-semibold text-slate-500">Original post</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">
                      <strong>{post.author_name}</strong> {intentConfig.intentLabel} {details}
                    </p>
                  </div>
                )}

                {/* 3. REACTION ROW (HIDDEN WHEN SHOW_REACTIONS = FALSE) */}
                {SHOW_REACTIONS && (
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-semibold relative">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReactionPicker(activeReactionPicker === post.post_id ? null : post.post_id)
                        }
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                          reactions.userReaction
                            ? 'bg-rose-50 text-rose-600 border border-rose-200 font-bold'
                            : 'hover:bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            reactions.userReaction ? 'text-rose-500 fill-rose-500' : 'text-slate-400 hover:text-rose-500'
                          }`}
                        />
                        {topEmojis.length > 0 && (
                          <span className="flex items-center gap-0.5 text-xs">
                            {topEmojis.map((e) => (
                              <span key={e}>{e}</span>
                            ))}
                          </span>
                        )}
                        <span>{reactions.total}</span>
                      </button>

                      {activeReactionPicker === post.post_id && (
                        <div className="absolute bottom-full left-0 mb-2 bg-white border border-slate-200 rounded-2xl p-2 shadow-xl flex items-center gap-1.5 z-30 animate-fadeIn select-none">
                          {EMOJI_OPTIONS.map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => handleSelectReaction(post.post_id, opt.emoji)}
                              className="p-1.5 text-lg hover:scale-125 transition-transform rounded-lg hover:bg-slate-100 cursor-pointer"
                              title={opt.label}
                            >
                              {opt.emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Footer: reacters summary ... action */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 min-w-0">
                    {replies.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCanConnectDrawerPost({
                            id: post.post_id,
                            targetName: targetPersonInPost,
                            isOwner: isOwnPost,
                            intentKey: originalIntentKey,
                          })
                        }
                        className="flex min-w-0 items-center gap-2 text-left hover:opacity-80 transition-opacity"
                      >
                        <span className="flex shrink-0 items-center -space-x-2">
                          {replies.slice(0, 3).map((r, idx) => (
                            <Avatar
                              key={idx}
                              src={r.authorAvatar}
                              name={r.authorName}
                              className="inline-block h-8 w-8 rounded-full ring-2 ring-white"
                              title={r.authorName}
                            />
                          ))}
                          {replies.length > 3 && (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-2xs font-bold text-slate-600 ring-2 ring-white">
                              +{replies.length - 3}
                            </span>
                          )}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-600">
                          {isOwnPost
                            ? intentConfig.ownerSummaryText(replies.length, targetPersonInPost)
                            : `${replies.length} ${replies.length === 1 ? 'person reacted' : 'people reacted'}`}
                        </span>
                      </button>
                    )}
                  </div>

                  {isOwnPost ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCanConnectDrawerPost({
                          id: post.post_id,
                          targetName: targetPersonInPost,
                          isOwner: true,
                          intentKey: originalIntentKey,
                        })
                      }
                      className="shrink-0 rounded-full bg-slate-950 hover:bg-black px-5 py-2.5 text-sm font-bold text-white transition-colors"
                    >
                      View responses ({replies.length})
                    </button>
                  ) : (
                    requestButton
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SharedContactModal
        postId={sharedContactPost?.id ?? null}
        sharedBy={sharedContactPost?.sharedBy ?? ''}
        onClose={() => setSharedContactPost(null)}
      />

      {/* Can Connect / Responses Drawer */}
      <CanConnectDrawer
        isOpen={Boolean(canConnectDrawerPost)}
        onClose={() => setCanConnectDrawerPost(null)}
        postId={canConnectDrawerPost?.id || null}
        targetPersonName={canConnectDrawerPost?.targetName || 'Target Connection'}
        isOwner={canConnectDrawerPost?.isOwner || false}
        intentKey={canConnectDrawerPost?.intentKey || 'WANTS_TO_MEET'}
        onSelectPerson={(person) => {
          setPreviewPerson(person);
        }}
        onExploreNetwork={() => {
          navigate('/discover');
        }}
      />

      {/* Profile Preview Modal */}
      <ProfilePreviewModal
        person={previewPerson}
        isOpen={Boolean(previewPerson)}
        onClose={() => setPreviewPerson(null)}
        onViewFullProfile={(person) => {
          setPreviewPerson(null);
          if (person.contactId) {
            navigate(`/connections/${person.contactId}`);
          } else {
            navigate('/discover');
          }
        }}
        onConnect={(person) => {
          setPreviewPerson(null);
          setWarmIntroUser({
            recommended_name: person.name,
            recommended_role: person.role,
            recommended_company: person.company,
            industry: 'Networking Ecosystem',
            reason: `Direct introduction path: ${person.networkingContext}`,
          });
        }}
      />

      {/* Warm Intro Modal */}
      {warmIntroUser && (
        <WarmIntroModal
          user={warmIntroUser}
          onClose={() => setWarmIntroUser(null)}
          onSuccess={() => {
            setWarmIntroUser(null);
          }}
        />
      )}
    </div>
  );
};

