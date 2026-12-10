function toggleMenu() {
  const navLinks = document.getElementById("navLinks");
  navLinks.classList.toggle("active");
}

// Carousel auto slide
let index = 0;
const slides = document.querySelectorAll(".carousel img");
const dots = document.querySelectorAll(".dot");

setInterval(() => {
  slides.forEach((img) => img.classList.remove("active"));
  dots.forEach((dot) => dot.classList.remove("active"));

  index = (index + 1) % slides.length;

  slides[index].classList.add("active");
  dots[index].classList.add("active");
}, 4000);

// Form validation
function validateForm() {
  const name = document.getElementById("name").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const email = document.getElementById("email").value.trim();
  const message = document.getElementById("message").value.trim();

  if (!name || !phone || !email || !message) {
    alert("Please fill in all fields.");
    return false;
  }

  // Basic email regex pattern
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    alert("Please enter a valid email address.");
    return false;
  }

  // Basic phone validation: digits, +, spaces, -, ()
  const phonePattern = /^[\d+\-\s\(\)]+$/;
  if (!phonePattern.test(phone)) {
    alert("Please enter a valid phone number.");
    return false;
  }

  alert("Form submitted successfully!");
  return false; // prevent real submission for demo
}
