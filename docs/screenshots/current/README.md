# Current app screens

The app as it looks on the default branch at commit `3914206` (30 Dec 2026). These are the screens the
pitch deck uses. When a screen changes, take its picture again and replace it here.

| Home | Jobs: For you | Job Fit | Résumé: ATS score | Interview debrief |
| --- | --- | --- | --- | --- |
| ![](home.png) | ![](jobs-for-you.png) | ![](job-fit.png) | ![](resume-ats.png) | ![](interview-debrief.png) |

- **Home** (`/`): the next step, the streak, applications and interviews, quick actions.
- **Jobs, For you tab** (`/jobs`): open jobs matched to the person's goal, skills, experience and city.
- **Job Fit** (`/jobs/<id>`): the fit score for one saved job.
- **Résumé, ATS score tab** (`/resume/<id>`): the live ATS score and the keywords it found.
- **Interview debrief** (`/interview/<id>`): a finished practice round, scored on four dimensions.

## How they were made

- The app's web build in production mode (`npx expo start --web --no-dev --minify`), so nothing shown
  only in development appears.
- A phone-sized window (390 × 844), saved at 2× (780 × 1688).
- The database was answered in the browser with sample data for one made-up person, Asha, a data
  analyst in Bengaluru with 2 years' experience. The names, jobs, scores and counts on these screens are
  sample data, not real users or live numbers (the "3,184" open jobs too).
- Only jobs companies posted themselves are shown, so the app's name, which appears on jobs it found,
  is in none of them.
