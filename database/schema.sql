CREATE DATABASE IF NOT EXISTS zelvani_digital_store
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zelvani_digital_store;

CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  phone         VARCHAR(15)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('buyer','seller','admin') DEFAULT 'buyer',
  status        ENUM('pending','approved','suspended') DEFAULT 'approved',
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE products (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  seller_id   INT NOT NULL,
  name        VARCHAR(150) NOT NULL,
  description TEXT,
  category    VARCHAR(60) DEFAULT 'General',
  price       DECIMAL(10,2) NOT NULL,
  stock       INT NOT NULL DEFAULT 0,
  image_path  VARCHAR(255),
  status      ENUM('active','hidden') DEFAULT 'active',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_category (category),
  FULLTEXT KEY ft_search (name, description)
);

CREATE TABLE orders (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id   INT NOT NULL,
  total      DECIMAL(10,2) NOT NULL,
  phone      VARCHAR(15) NOT NULL,
  status     ENUM('pending','paid','failed','cancelled') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (buyer_id) REFERENCES users(id)
);

CREATE TABLE order_items (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  order_id   INT NOT NULL,
  product_id INT NOT NULL,
  quantity   INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE payments (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  order_id            INT NOT NULL,
  merchant_request_id VARCHAR(60),
  checkout_request_id VARCHAR(60) UNIQUE,
  mpesa_receipt       VARCHAR(30),
  amount              DECIMAL(10,2),
  phone               VARCHAR(15),
  result_code         INT,
  result_desc         VARCHAR(255),
  status              ENUM('pending','success','failed') DEFAULT 'pending',
  raw_callback        JSON,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

INSERT INTO users (full_name, email, phone, password_hash, role, status)
VALUES (
  'ZELVANI Digital Store Admin',
  'admin@zelvanidigitalstore.co.ke',
  '254700000000',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'admin',
  'approved'
);