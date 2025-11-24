
-- Création de la base
CREATE DATABASE IF NOT EXISTS gestioneolienne;
USE gestioneolienne;

-- Table : turbines
CREATE TABLE IF NOT EXISTS turbines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255),
  location VARCHAR(255),
  install_date VARCHAR(50),
  rated_power_kw DOUBLE DEFAULT 3
);

-- Table : maintenance
CREATE TABLE IF NOT EXISTS maintenance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turbine_id INT,
  date VARCHAR(50),
  type VARCHAR(255),
  notes TEXT,
  cost DOUBLE,
  FOREIGN KEY (turbine_id) REFERENCES turbines(id)
);

-- Table : faults
CREATE TABLE IF NOT EXISTS faults (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turbine_id INT,
  date VARCHAR(50),
  description TEXT,
  severity VARCHAR(50),
  FOREIGN KEY (turbine_id) REFERENCES turbines(id)
);

-- Table : sensors
CREATE TABLE IF NOT EXISTS sensors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turbine_id INT,
  date VARCHAR(50),
  vibration DOUBLE,
  temperature DOUBLE,
  FOREIGN KEY (turbine_id) REFERENCES turbines(id)
);

-- Table : performance
CREATE TABLE IF NOT EXISTS performance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  turbine_id INT,
  date VARCHAR(50),
  capacity_factor DOUBLE,
  FOREIGN KEY (turbine_id) REFERENCES turbines(id)
);

-- Table : users
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(255) UNIQUE,
  password_hash VARCHAR(64),
  role VARCHAR(50)
);

-- Default users
INSERT IGNORE INTO users (username, password_hash, role)
VALUES 
('admin', SHA2('admin', 256), 'admin'),
('client', SHA2('client', 256), 'client');
