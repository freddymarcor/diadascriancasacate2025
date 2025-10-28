-- Adicionar campos de controle ao vivo
ALTER TABLE people ADD COLUMN display_order INTEGER DEFAULT 0;
ALTER TABLE people ADD COLUMN is_unlocked BOOLEAN DEFAULT 0;
ALTER TABLE people ADD COLUMN unlocked_at DATETIME;

-- Criar tabela de controle do evento ao vivo
CREATE TABLE IF NOT EXISTS live_event_control (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  current_photo_id INTEGER,
  is_event_active BOOLEAN DEFAULT 0,
  started_at DATETIME,
  FOREIGN KEY (current_photo_id) REFERENCES people(id)
);

-- Inserir registro inicial de controle
INSERT OR IGNORE INTO live_event_control (id, is_event_active) VALUES (1, 0);

-- Criar índices
CREATE INDEX IF NOT EXISTS idx_people_display_order ON people(display_order);
CREATE INDEX IF NOT EXISTS idx_people_unlocked ON people(is_unlocked);
