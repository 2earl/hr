# System & Psychological Design — 2earl HR (`hr.2earl.com`)

> **Core Thesis:** Modern recruiting ("talent acquisition") fails because its instruments are obvious. When you ask a candidate _"Are you honest?"_ or _"What are your values?"_, you invite performance and lying (social desirability bias). **2earl HR** is designed for **Person Acquisition** (_Al-Insan_): discerning **who a person truly is**—their _amanah_ (trustworthiness), _quwwah_ (competence), _akhlaq_ (character), and _taqwa_ (inner integrity when unwatched)—through **Irfan (deep experiential insight)**, **Ilm (structured behavioral evidence)**, and **Hikmat (balanced wisdom)**.

---

## 1. Why Obvious Hiring Processes Miss the Truth

1. **The Transparency Trap (Goodhart's Law in Hiring):**
   The moment a rubric or "values question" is obvious, candidates optimize for the rubric rather than revealing their character. Smooth talkers pass; quiet, sincere people are often overlooked.
2. **Surface Signals vs. Inner Reality:**
   CVs, titles, and rehearsed STAR answers measure _privilege_ and _interview prep_, not _amanah_.
3. **What _Taqwa_-Priority Organizations Actually Need:**
   An organization that prioritizes _taqwa_, _adab_, and _akhlaq_ is not merely collecting skills—it is **collecting trust and good people**. A single person with high skill and low _amanah_ corrodes a team; a person with _amanah_ and _quwwah_ multiplies _barakah_.

---

## 2. The Firasah Framework: Irfan, Ilm & Hikmat

In Islamic tradition, **Firasah (فراسة)** is disciplined discernment—never guesswork, never spying into private sins (_tajassus_), and never malicious entrapment (_makr_). It combines three layers:

| Layer             | Meaning in 2earl HR                                   | What the Platform Captures                                                                                                     |
| :---------------- | :---------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| **Ilm (علم)**     | Observable, factual evidence across time              | Kept micro-commitments, response punctuality, factual consistency across stages, work-sample artifacts.                        |
| **Irfan (عرفان)** | Deep pattern recognition between the lines            | How the candidate treats lower-power touchpoints, handles ambiguity, attributes credit/blame, and reacts to gentle correction. |
| **Hikmat (حكمة)** | Placing every person and signal in its rightful place | _Shura_ (multi-reviewer) synthesis weighing _Quwwah_ + _Amanah_ without reducing a human being to an automated score.          |

---

## 3. Non-Obvious Signal Architecture ("Mirrors" & Asymmetric Prompts)

To prevent performative lying, **candidates never see internal discernment tags or the underlying behavioral hypotheses**. The process feels warm, dignified, and natural—while quietly creating **asymmetric situations where character reveals itself**.

### 3.1 Asymmetric Dilemma Prompts (No Obvious "Right" Answer)

Instead of _"Tell us about your integrity"_, `jobs.values_prompt` and structured interview guides present **realistic tensions where self-interest, ego, or fear collide with quiet _amanah_**:

- **The Unwatched Flaw:** _"Describe a time you spotted a subtle mistake in your own or a colleague's work right before delivery, when nobody else would have noticed. What did you do?"_
  - _What it surfaces:_ Does the person protect the _amanah_ of the work quietly, or rationalize shortcuts when nobody is auditing?
- **The Invitation to Vent (_Ghiba_ Test):** _"What frustrated you most about your previous team or leadership?"_
  - _What it surfaces:_ A subtle invitation to backbite. Does the candidate engage in character assassination and blame-shifting, or critique systems/processes with fairness (_'adl_) and _adab_?
- **The Underspecified Brief:** _"Meet First"_ or work-sample prompts intentionally leave one reasonable edge case unstated.
  - _What it surfaces:_ Humility (_tawadu'_) to ask clarifying questions vs. arrogant fabrication vs. blaming the brief.
- **Gentle Correction Under Pressure:** During the interview, the reviewer calmly introduces a counter-perspective or minor critique.
  - _What it surfaces:_ Defensive ego (_kibr_) vs. sycophantic agreement vs. grounded curiosity and truth-seeking.

### 3.2 Micro-Amanah & "No-Stakes" Touchpoint Signals

- **How They Treat Those Without Power:**
  Every touchpoint—including coordinator scheduling emails, receptionist/admin interactions, and asynchronous follow-ups—can log a brief _Adab Touchpoint Note_. How a candidate treats someone who "cannot get them hired" is one of the purest indicators of _akhlaq_.
- **Small Promises (_Wafa bil-'Ahd_):**
  Without artificial time pressure, we observe whether the candidate honors small, self-chosen commitments (e.g., _"I'll send that link by Thursday"_): do they deliver, or communicate proactively before a deadline if something changes?

### 3.3 Cross-Stage Consistency Mirror

- **Temporal Comparison:**
  The _Shura_ review view places the candidate's initial `meet_first_note` alongside interview notes and `offer` discussions. Contradictions between early claims and later behavior (e.g., claiming "team-first" initially, then taking sole credit or demanding zero-compromise terms later) are surfaced for human review.
- **Human-Tagged Attribution Markers (Never Automated):**
  Reviewers record structured observations during `candidate_feedback`:
  - `credit_posture`: `'generous_we' | 'balanced' | 'self_centered'`
  - `blame_posture`: `'owns_mistakes' | 'contextual' | 'deflects'`
  - `correction_response`: `'truth_seeking' | 'defensive' | 'sycophantic'`
  - `ghiba_restraint`: `'fair_and_dignified' | 'mild_venting' | 'backbiting'`

---

## 4. The Trust Ledger: Post-Hire Person & _Taqwa_ Continuity

For organizations that prioritize _taqwa_, hiring is only the beginning of _Person Acquisition_. Once a candidate is hired (`POST /v1/orgs/:orgId/candidates/:id/hire`), the platform builds **organizational trust memory**—without surveillance:

1. **Amanah Covenants (_'Aqd_ Clarity):**
   - Clear mutual agreements on role stewardship, boundaries, and expectations—eliminating _gharar_ (ambiguity) from day one.
2. **30 / 60 / 90-Day _Shura_ Check-ins:**
   - Bidirectional check-ins: not just _"Is the employee performing?"_, but _"Did the organization keep its promises to this person?"_
3. **Private _Naseehah_ & Reliability Continuity:**
   - Structured records of kept covenants, mentorship/helping others succeed, and sincere private counsel—never public leaderboards, never surveillance scores.

---

## 5. Strict Boundaries: Discernment vs. Entrapment

1. **No _Tajassus_ (Prying):** Never inspect private personal life, worship, social media snooping, or off-duty behavior. Only evaluate conduct within the professional and _'aqd_ relationship.
2. **No _Makr_ (Deceptive Traps):** Prompts and scenarios must be **honest, realistic, and dignified**. Never lie to a candidate or stage fake crises.
3. **Human _Shura_ Holds the _Amanah_:** The system surfaces patterns (_Ilm_ & _Irfan_) to human reviewers; it **never** auto-rejects or computes a hidden "taqwa score."
4. **Dignified Closure (_Adab_):** Even when a candidate is not selected, communication is timely, respectful, and never exposes internal _Firasah_ tags.
