const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, default: "" },
    role: { type: String, default: "customer", enum: ["customer", "admin", "restaurant", "courier"] }
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", UserSchema);

