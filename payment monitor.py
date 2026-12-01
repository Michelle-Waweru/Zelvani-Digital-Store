import time
import mysql.connector
import requests
import urllib.parse

# --- CONFIGURATION ---
# 1. Put your exact MySQL password here (the same one in your .env file)
DB_PASSWORD = "YOUR_MYSQL_PASSWORD_HERE"

# 2. Put your CallMeBot API key here
CALLMEBOT_API_KEY = "YOUR_API_KEY_HERE"

# 3. Put your personal WhatsApp number here (starts with 254, no plus sign)
MY_WHATSAPP_NUMBER = "2547XXXXXXXX"

# --- DATABASE CONFIG ---
db_config = {
    "host": "localhost",
    "user": "root",
    "password": DB_PASSWORD,
    "database": "zelvani_digital_store"
}

def send_whatsapp_alert(message):
    try:
        encoded_message = urllib.parse.quote(message)
        url = f"https://api.callmebot.com/whatsapp.php?phone={MY_WHATSAPP_NUMBER}&text={encoded_message}&apikey={CALLMEBOT_API_KEY}"
        
        response = requests.get(url)
        if response.status_code == 200:
            print("WhatsApp alert sent!")
        else:
            print(f"Failed to send. Status: {response.status_code}")
    except Exception as e:
        print(f"WhatsApp Error: {e}")

def monitor_payments():
    print("Starting ZELVANI Payment Monitor...")
    print("Monitoring for successful payments...")
    
    # We use this to remember which orders we already alerted you about
    notified_orders = set()

    while True:
        try:
            db = mysql.connector.connect(**db_config)
            cursor = db.cursor(dictionary=True)
            
            # Look for orders that are marked as 'paid'
            cursor.execute("""
                SELECT o.id, o.total, o.county, u.full_name, u.phone 
                FROM orders o 
                JOIN users u ON o.buyer_id = u.id 
                WHERE o.status = 'paid'
            """)
            paid_orders = cursor.fetchall()

            for order in paid_orders:
                # If we haven't sent an alert for this order yet
                if order['id'] not in notified_orders:
                    msg = (
                        f"PAYMENT RECEIVED!\n"
                        f"Order #{order['id']}\n"
                        f"Customer: {order['full_name']} ({order['phone']})\n"
                        f"Amount: KES {order['total']}\n"
                        f"Location: {order['county']}\n\n"
                        f"Please process the delivery."
                    )
                    send_whatsapp_alert(msg)
                    notified_orders.add(order['id'])

            db.close()
        except Exception as e:
            print(f"Database error: {e}")
            
        # Wait 15 seconds before checking again
        time.sleep(15)

if __name__ == "__main__":
    monitor_payments()