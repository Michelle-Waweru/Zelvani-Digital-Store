import os
from PIL import Image

# Define the folder where your product images are saved
UPLOAD_FOLDER = os.path.join(os.getcwd(), 'public', 'uploads')

def optimize_images():
    print("Starting image optimization...")
    
    if not os.path.exists(UPLOAD_FOLDER):
        print(f"Error: Folder not found at {UPLOAD_FOLDER}")
        return

    # Get all files in the folder
    files = os.listdir(UPLOAD_FOLDER)
    optimized_count = 0

    for filename in files:
        # Only process image files
        if filename.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
            filepath = os.path.join(UPLOAD_FOLDER, filename)
            
            # Check current file size (in kilobytes)
            file_size_kb = os.path.getsize(filepath) / 1024
            
            # Skip if it's already small (less than 100KB)
            if file_size_kb < 100:
                continue
                
            try:
                # Open the image
                img = Image.open(filepath)
                
                # Resize if the image is larger than 800x800 (maintains aspect ratio)
                img.thumbnail((800, 800), Image.Resampling.LANCZOS)
                
                # Save the optimized image back to the same path
                # quality=85 reduces file size significantly without losing much visual quality
                if filename.lower().endswith(('.jpg', '.jpeg')):
                    img.save(filepath, optimize=True, quality=85)
                elif filename.lower().endswith('.webp'):
                    img.save(filepath, optimize=True, quality=85)
                elif filename.lower().endswith('.png'):
                    img.save(filepath, optimize=True)
                
                new_size_kb = os.path.getsize(filepath) / 1024
                print(f"Optimized: {filename} ({int(file_size_kb)}KB -> {int(new_size_kb)}KB)")
                optimized_count += 1
                
            except Exception as e:
                print(f"Failed to optimize {filename}: {e}")

    if optimized_count == 0:
        print("All images are already optimized or no images found.")
    else:
        print(f"Successfully optimized {optimized_count} images!")

if __name__ == "__main__":
    optimize_images()