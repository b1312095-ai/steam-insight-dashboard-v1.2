CREATE TABLE IF NOT EXISTS games (
 AppID INTEGER PRIMARY KEY, Name TEXT NOT NULL, Release_Date TEXT, Release_Year INTEGER,
 Estimated_Owners TEXT, Est_Owners_Mid REAL, Est_Revenue REAL, Peak_CCU INTEGER,
 Price REAL, Price_Tier TEXT, Monetization_Model TEXT, Discount REAL,
 Windows INTEGER, Mac INTEGER, Linux INTEGER, Platform_Count INTEGER,
 Positive INTEGER, Negative INTEGER, Total_Reviews INTEGER, Positive_Rate REAL, Negative_Rate REAL,
 Studio_Tier TEXT, Primary_Genre TEXT, Genres TEXT, Has_AI TEXT, Developers TEXT, Publishers TEXT
);
CREATE INDEX IF NOT EXISTS idx_games_year ON games(Release_Year);
CREATE INDEX IF NOT EXISTS idx_games_genre ON games(Primary_Genre);
CREATE INDEX IF NOT EXISTS idx_games_studio ON games(Studio_Tier);
CREATE INDEX IF NOT EXISTS idx_games_price_tier ON games(Price_Tier);
