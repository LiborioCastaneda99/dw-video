import unittest

from fastapi.testclient import TestClient

import app as extractor


class ExtractorTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(extractor.app)

    def test_health_endpoint(self) -> None:
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["service"], "videoflow-extractor")

    def test_extract_endpoint_rejects_invalid_host(self) -> None:
        resp = self.client.post("/api/extract", json={"url": "https://example.com/video.mp4"})
        self.assertEqual(resp.status_code, 400)

    def test_download_endpoint_rejects_bad_token(self) -> None:
        resp = self.client.get("/api/download", params={"token": "invalid-token-value-123456"})
        self.assertEqual(resp.status_code, 400)
    def test_detects_supported_social_platforms(self) -> None:
        self.assertEqual(
            extractor.detect_supported_platform("https://www.facebook.com/reel/123456789")[0],
            "Facebook",
        )
        self.assertEqual(
            extractor.detect_supported_platform("https://fb.watch/abcDEF123/")[0],
            "Facebook",
        )
        self.assertEqual(
            extractor.detect_supported_platform("https://www.instagram.com/reel/CxYz123/")[0],
            "Instagram",
        )
        self.assertEqual(
            extractor.detect_supported_platform("https://vm.tiktok.com/ZM8abc123/")[0],
            "TikTok",
        )
        self.assertEqual(
            extractor.detect_supported_platform("https://youtu.be/dQw4w9WgXcQ")[0],
            "YouTube",
        )

    def test_blocks_ssrf_and_unsupported_hosts(self) -> None:
        invalid_urls = [
            "http://127.0.0.1/video",
            "https://localhost:8000/video",
            "https://169.254.169.254/latest/meta-data",
            "https://facebook.com.attacker.com/reel/1",
            "https://user:pass@www.facebook.com/reel/1",
            "ftp://facebook.com/video.mp4",
            "https://example.com/video.mp4",
        ]
        for bad in invalid_urls:
            with self.assertRaises(ValueError, msg=f"Should reject {bad}"):
                extractor.detect_supported_platform(bad)

    def test_signed_token_roundtrip_and_expiry(self) -> None:
        token = extractor.create_signed_token({"kind": "download", "url": "https://fb.watch/abc/"}, ttl=60)
        payload = extractor.verify_signed_token(token, "download")
        self.assertEqual(payload["url"], "https://fb.watch/abc/")

        with self.assertRaises(extractor.HTTPException) as ctx:
            extractor.verify_signed_token(token, "thumbnail")
        self.assertEqual(ctx.exception.status_code, 403)

        expired_token = extractor.create_signed_token(
            {"kind": "download", "url": "https://fb.watch/abc/"}, ttl=-10
        )
        with self.assertRaises(extractor.HTTPException) as ctx_exp:
            extractor.verify_signed_token(expired_token, "download")
        self.assertEqual(ctx_exp.exception.status_code, 410)

    def test_normalize_formats_facebook_hd_sd(self) -> None:
        sample_info = {
            "title": "Mi Reel de Prueba / 2026!",
            "duration": 30,
            "formats": [
                {
                    "format_id": "sd",
                    "ext": "mp4",
                    "height": 360,
                    "vcodec": "avc1",
                    "acodec": "mp4a",
                    "tbr": 600,
                },
                {
                    "format_id": "hd",
                    "ext": "mp4",
                    "height": 720,
                    "vcodec": "avc1",
                    "acodec": "mp4a",
                    "tbr": 1800,
                },
                {
                    "format_id": "140",
                    "ext": "m4a",
                    "vcodec": "none",
                    "acodec": "mp4a",
                    "abr": 128,
                },
            ],
        }
        formats, preview_url = extractor.normalize_formats(
            sample_info, "https://www.facebook.com/reel/123", "https://extractor.example.com"
        )
        self.assertGreaterEqual(len(formats), 3)
        self.assertEqual(formats[0].resolution, "720p")
        self.assertEqual(formats[0].quality, "HD")
        self.assertEqual(formats[1].resolution, "360p")
        self.assertEqual(formats[1].quality, "SD")
        self.assertTrue(formats[-1].audioOnly)
        self.assertIsNotNone(preview_url)
        self.assertIn("/api/preview?token=", preview_url or "")

    def test_sanitize_filename(self) -> None:
        name = extractor.sanitize_filename("Hola: ¿Cómo estás? #reel", "720p", "mp4")
        self.assertTrue(name.endswith("_720p.mp4"))
        self.assertNotIn(":", name)
        self.assertNotIn("?", name)


if __name__ == "__main__":
    unittest.main()
