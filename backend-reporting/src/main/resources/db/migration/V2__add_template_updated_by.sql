-- Colonne updated_by pour tracer l'utilisateur qui modifie un modèle
ALTER TABLE templates
ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id);
