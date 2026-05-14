-- Run once on existing databases: adds JSON profile for role-specific signup fields.
ALTER TABLE users ADD COLUMN profile JSON NULL AFTER role;
