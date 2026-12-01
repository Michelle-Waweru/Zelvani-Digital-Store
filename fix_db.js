require('dotenv').config();
const mysql = require('mysql2/promise');

async function updateDatabase() {
  console.log("Attempting to connect to MySQL...");
  
  try {
    const pool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'zelvani_digital_store',
      connectTimeout: 5000
    });

    console.log("Connection established. Sending ALTER commands...");
    
    await pool.query("ALTER TABLE orders ADD COLUMN address VARCHAR(255) DEFAULT NULL;");
    console.log("Added 'address' column.");
    
    await pool.query("ALTER TABLE orders ADD COLUMN notified TINYINT DEFAULT 0;");
    console.log("Added 'notified' column.");
    
    console.log("Database updated successfully.");
    process.exit(0);
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log("The columns already exist. You are good to go.");
      process.exit(0);
    }
    console.error("Connection or Query Error:", err.message);
    process.exit(1);
  }
}

updateDatabase();