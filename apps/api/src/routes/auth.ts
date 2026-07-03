import { Router } from 'express';
import { env, isGithubOAuthConfigured } from '../config.js';
import { signToken } from '../middleware/auth.js';
import { upsertGithubUser } from '../db/queries.js';

const router = Router();

router.get('/github', (_req, res) => {
  if (!isGithubOAuthConfigured()) {
    res.status(501).json({ error: 'GitHub OAuth not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.' });
    return;
  }
  const params = new URLSearchParams({
    client_id: env.githubClientId,
    redirect_uri: env.githubCallbackUrl,
    scope: 'read:user user:email repo',
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
});

router.get('/github/callback', async (req, res) => {
  try {
    if (!isGithubOAuthConfigured()) {
      res.redirect(`${env.appUrl}?auth=not_configured`);
      return;
    }
    const code = req.query.code as string;
    if (!code) {
      res.redirect(`${env.appUrl}?auth=failed`);
      return;
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: env.githubClientId,
        client_secret: env.githubClientSecret,
        code,
      }),
    });
    const tokenData = await tokenRes.json() as { access_token?: string };
    if (!tokenData.access_token) {
      res.redirect(`${env.appUrl}?auth=failed`);
      return;
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CodeAtlas-AI',
      },
    });
    const ghUser = await userRes.json() as {
      id: number; login: string; email?: string; name?: string; avatar_url?: string;
    };

    const user = await upsertGithubUser({
      githubId: String(ghUser.id),
      email: ghUser.email,
      name: ghUser.name ?? ghUser.login,
      avatarUrl: ghUser.avatar_url,
      accessToken: tokenData.access_token,
    });

    const token = signToken({ userId: user.id, githubId: user.github_id });
    res.redirect(`${env.appUrl}?token=${token}`);
  } catch (error) {
    console.error(error);
    res.redirect(`${env.appUrl}?auth=failed`);
  }
});

export default router;
