-- Everything here is rebuilt from nflverse by `tell-meter load`. There is no user data.
-- Safe to run again: it only creates what is missing.

CREATE TABLE IF NOT EXISTS game (
  id          text PRIMARY KEY,
  season      int  NOT NULL,
  week        int  NOT NULL,
  phase       text NOT NULL,
  date        date NOT NULL,
  away        text NOT NULL,
  home        text NOT NULL,
  away_score  int  NOT NULL,
  home_score  int  NOT NULL
);
CREATE INDEX IF NOT EXISTS game_season_week ON game (season, week);

-- One run/pass call. pass_chance is the model's estimate before the snap; surprise is in bits.
CREATE TABLE IF NOT EXISTS play (
  game_id       text NOT NULL REFERENCES game ON DELETE CASCADE,
  play_id       int  NOT NULL,
  offense       text NOT NULL,
  drive         int  NOT NULL,
  drive_result  text,
  quarter       int  NOT NULL,
  clock         text NOT NULL,
  down          int  NOT NULL,
  to_go         int  NOT NULL,
  yards_to_goal int  NOT NULL,
  is_pass       boolean NOT NULL,
  pass_chance   double precision NOT NULL CHECK (pass_chance BETWEEN 0 AND 1),
  surprise      double precision NOT NULL,
  description   text NOT NULL,
  PRIMARY KEY (game_id, play_id)
);

-- One offense in one game.
CREATE TABLE IF NOT EXISTS team_game (
  game_id          text NOT NULL REFERENCES game ON DELETE CASCADE,
  team             text NOT NULL,
  calls            int  NOT NULL,
  guessed          double precision NOT NULL, -- share of calls the model got right
  expected_guessed double precision NOT NULL, -- share it expects if the team follows the league model
  surprise         double precision NOT NULL, -- average bits; 1.0 is a coin flip, lower is easier to read
  predictability   int  NOT NULL CHECK (predictability BETWEEN 0 AND 100), -- percentile among loaded team-games
  PRIMARY KEY (game_id, team)
);

-- A situation where the offense gave its call away.
CREATE TABLE IF NOT EXISTS tell (
  game_id         text NOT NULL,
  team            text NOT NULL,
  rank            int  NOT NULL,
  situation       text NOT NULL,
  leans_pass      boolean NOT NULL,
  passes          int  NOT NULL,
  calls           int  NOT NULL,
  expected        double precision NOT NULL, -- league pass rate for these same plays
  season_passes   int  NOT NULL,             -- earlier games this season only
  season_calls    int  NOT NULL,
  season_expected double precision,
  habit           boolean NOT NULL,          -- already a lean in earlier games this season
  chance          double precision NOT NULL, -- how often luck alone shows a tell this strong in a game
  play_ids        int[] NOT NULL,
  PRIMARY KEY (game_id, team, rank),
  FOREIGN KEY (game_id, team) REFERENCES team_game ON DELETE CASCADE
);

-- One offense over a season. Ranked by gap: what it gave away beyond its situations.
CREATE TABLE IF NOT EXISTS team_season (
  season           int  NOT NULL,
  team             text NOT NULL,
  rank             int  NOT NULL,            -- 1 is easiest to read
  games            int  NOT NULL,
  calls            int  NOT NULL,
  guessed          double precision NOT NULL,
  expected_guessed double precision NOT NULL,
  gap              double precision NOT NULL, -- guessed - expected_guessed
  margin           double precision NOT NULL, -- half of the 95% range around gap
  epa              double precision NOT NULL, -- expected points added per call
  PRIMARY KEY (season, team)
);

-- A situation where the offense leaned further than the league all season.
CREATE TABLE IF NOT EXISTS habit (
  season       int  NOT NULL,
  team         text NOT NULL,
  rank         int  NOT NULL,
  situation    text NOT NULL,
  leans_pass   boolean NOT NULL,
  passes       int  NOT NULL,
  calls        int  NOT NULL,
  expected     double precision NOT NULL, -- league pass rate for these plays
  games_leaned int  NOT NULL,
  games        int  NOT NULL,             -- games with at least one such call
  PRIMARY KEY (season, team, rank),
  FOREIGN KEY (season, team) REFERENCES team_season ON DELETE CASCADE
);

-- What the calculator needs for each team's next game. One season at a time: the latest one loaded.
CREATE TABLE IF NOT EXISTS calculator_team (
  team         text PRIMARY KEY,
  season       int   NOT NULL,
  games        int   NOT NULL,
  leans        jsonb NOT NULL, -- pass and shotgun rates above or below the league model, shrunk toward zero
  run_defense  int   NOT NULL, -- 1 allows the fewest expected points per run
  pass_defense int   NOT NULL
);
