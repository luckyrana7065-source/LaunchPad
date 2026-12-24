# Instagram posts for the waitlist

| Folder | What | Size |
|---|---|---|
| `waitlist-poster` | Looping "launching soon" poster | 1080×1350, 10 s, plus a still |
| `waitlist-reel` (`jhooth`) | Hinglish reel: "Job hunt ka sabse bada jhooth?" | 1080×1920, 39 s, with sound |
| `waitlist-reel` (`dost`) | Hinglish reel: Rohan vs Priya, split screen | 1080×1920, 36 s, with sound |
| `waitlist-reel` (`features`) | English reel: "STOP applying to every job" | 1080×1920, 34 s, with sound |

Open the `.html` in a browser to preview it. `node render.js` writes the finished files to
`out/` (not in git); in `waitlist-reel`, name the reels you want: `node render.js jhooth dost features`.
It needs Playwright, ffmpeg and, for the reels' sound, Python 3 with numpy.

The scores, names and jobs shown are examples, not user results.

The characters, jokes, music and effects are our own. The logo is `assets/brand/naukriswitch` and draws itself as it does in the app.
