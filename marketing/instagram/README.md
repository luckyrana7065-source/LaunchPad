# Instagram posts for the waitlist

| Folder | What | Size |
|---|---|---|
| `waitlist-poster` | Looping "launching soon" poster | 1080×1350, 10 s, plus a still |
| `waitlist-reel` (`jhooth`) | Hinglish reel: "Job hunt ke 3 sabse bade jhooth" | 1080×1920, 43 s, with voice |
| `waitlist-reel` (`dost`) | Hinglish reel: Rohan vs Priya, the bet | 1080×1920, 48 s, with voice |
| `waitlist-reel` (`sharma`) | Hinglish story: Papa, Aman and Sharma ji ka beta | 1080×1920, 53 s, with voice |
| `waitlist-reel` (`scooter`) | Hinglish story: Papa ka scooter | 1080×1920, 59 s, with voice |
| `waitlist-reel` (`tota`) | Hinglish comedy: Mama ka tota vs the career quiz | 1080×1920, 58 s, with voice |
| `waitlist-reel` (`founder`) | The founder's own talk with the real app, glass interface and lens effects | 1080×1920, 60 s, with their voice |
| `waitlist-reel` (`features`) | English reel: "STOP applying to every job" | 1080×1920, 34 s, with sound |

Open the `.html` in a browser to preview it. `node render.js` writes the finished files to
`out/` (not in git); in `waitlist-reel`, name the reels you want: `node render.js jhooth dost sharma scooter tota features`.
It needs Playwright, ffmpeg and, for the reels' sound, Python 3 with numpy.

The people in the Hinglish reels are 3D cartoons, built and rendered by the scripts in `waitlist-reel/cartoon/` with
Blender's Python module (`pip install bpy`, Python 3.11). Their pictures are not in git, so render them before the reels
(about an hour a reel on 4 cores; finished pictures are skipped on a second run):

```bash
node cartoon/beats.js out/beats.json
python cartoon/sets.py "$PWD/out/frames/sets" 0.65 office night day living messy tidy stage dining door gali campus barish jyotish
python cartoon/act.py out/beats.json "$PWD/out/frames" jhooth
```

`cast.py` holds how each person looks, and `act.py` what they do in each beat. Changing `VOICE` or a beat's length means
rendering that beat again. `sharma` also needs `out/frames/sets/chintu.png`, a square crop of his face from beat 12.

The Hinglish reels have a recorded voiceover in `waitlist-reel/voice/` (AI voices, made with vidIQ). `VOICE` in
`hinglish.html` lines each beat up with it: new recordings need new times there. Delete an `.mp3` and its `VOICE`
entry to go back to music only.

The `founder` reel is cut from a recorded talk and an app screen recording. Neither is in git, nor is anything made from
them. `founder_prep.py` says how to make the pieces (voice, cut-out speaker, app moments), then:

```bash
PYTHON=python3 node render.js founder
```

That Python needs numpy and opencv. `CUTS` in `founder_prep.py` picks the words, `SAY` and `REST` in `founder.html` time the
captions, and `BEATS` holds each scene. The résumé preview and file list in the recording show private details: keep them out.

The scores, names and jobs shown are examples, not user results.

The characters, jokes, music and effects are our own. The logo is `assets/brand/naukriswitch` and draws itself as it does in the app.
