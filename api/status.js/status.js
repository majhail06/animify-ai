
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const key = process.env.AGNES_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "AGNES_API_KEY is missing."
    });
  }

  const videoId = req.query.video_id;
  const model = req.query.model || "agnes-video-2.5-flash";

  if (!videoId) {
    return res.status(400).json({
      error: "Missing video ID."
    });
  }

  try {
    const url = new URL("https://apihub.agnes-ai.com/agnesapi");
    url.searchParams.set("video_id", videoId);
    url.searchParams.set("model_name", model);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${key}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || "Status check failed."
      });
    }

    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      error: "Server error."
    });
  }
}
