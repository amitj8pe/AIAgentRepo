import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / '.env')

@dataclass(frozen=True)
class Settings:
    mode: str = 'demo'
    openai_key: str = ''
    google_key: str = ''
    intent_model: str = 'gpt-4.1-mini'
    search_model: str = 'gpt-4.1'
    max_restaurants: int = 6
    menu_concurrency: int = 3

    @classmethod
    def from_env(cls):
        return cls(os.getenv('APP_MODE', 'demo').lower(),
                   os.getenv('OPENAI_API_KEY', ''), os.getenv('GOOGLE_MAPS_API_KEY', ''),
                   os.getenv('OPENAI_INTENT_MODEL', 'gpt-4.1-mini'),
                   os.getenv('OPENAI_SEARCH_MODEL', 'gpt-4.1'),
                   min(20, max(1, int(os.getenv('MAX_RESTAURANTS', '6')))),
                   min(5, max(1, int(os.getenv('MENU_CONCURRENCY', '3')))))

    def validate(self):
        if self.mode not in ('demo', 'live'):
            raise ValueError('APP_MODE must be demo or live')
        if self.mode == 'live' and not (self.openai_key and self.google_key):
            raise ValueError('Live mode requires OPENAI_API_KEY and GOOGLE_MAPS_API_KEY')
