const express = require('express');
const axios = require('axios');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

const YT_SEARCH_URL = 'https://www.googleapis.com/youtube/v3/search';
const YT_VIDEOS_URL = 'https://www.googleapis.com/youtube/v3/videos';

router.get('/', authMiddleware, async (req, res) => {
  const { q } = req.query;

  if (!q || q.trim().length < 2) {
    return res.status(400).json({ error: 'Informe ao menos 2 caracteres para buscar.' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'YOUTUBE_API_KEY não configurada no servidor.' });
  }

  try {
    // Passo 1: buscar IDs dos vídeos
    const searchResp = await axios.get(YT_SEARCH_URL, {
      params: {
        key: apiKey,
        q: q.trim(),
        part: 'snippet',
        type: 'video',
        videoCategoryId: '10', // Music
        maxResults: 10,
      },
    });

    const items = searchResp.data.items;
    if (!items || items.length === 0) {
      return res.json({ videos: [] });
    }

    const ids = items.map((i) => i.id.videoId).join(',');

    // Passo 2: buscar duração (contentDetails) dos vídeos encontrados
    const detailsResp = await axios.get(YT_VIDEOS_URL, {
      params: {
        key: apiKey,
        id: ids,
        part: 'contentDetails,snippet',
      },
    });

    const detailsMap = {};
    for (const v of detailsResp.data.items) {
      detailsMap[v.id] = parseDuration(v.contentDetails.duration);
    }

    const videos = items.map((item) => {
      const videoId = item.id.videoId;
      const dur = detailsMap[videoId] || { seconds: 0, label: '0:00' };
      return {
        videoId,
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        thumbnail:
          item.snippet.thumbnails?.medium?.url ||
          item.snippet.thumbnails?.default?.url ||
          '',
        duration_seconds: dur.seconds,
        duration_label: dur.label,
      };
    });

    res.json({ videos });
  } catch (err) {
    const status = err.response?.status;
    if (status === 400) return res.status(400).json({ error: 'Parâmetros de busca inválidos.' });
    if (status === 403) return res.status(503).json({ error: 'Cota da API do YouTube excedida ou chave inválida.' });
    res.status(502).json({ error: 'Erro ao buscar no YouTube. Tente novamente.' });
  }
});

// Converte duração ISO 8601 (PT4M13S) → { seconds: 253, label: '4:13' }
function parseDuration(iso) {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return { seconds: 0, label: '0:00' };

  const h = parseInt(match[1] || '0');
  const m = parseInt(match[2] || '0');
  const s = parseInt(match[3] || '0');
  const total = h * 3600 + m * 60 + s;

  const label = h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;

  return { seconds: total, label };
}

module.exports = router;
