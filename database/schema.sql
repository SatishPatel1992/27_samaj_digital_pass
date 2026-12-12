CREATE TABLE families (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 family_name VARCHAR(150) NOT NULL,
 village VARCHAR(100) NULL,
 whatsapp VARCHAR(20) NOT NULL,
 email VARCHAR(190) NULL,
 lunch_qty INT UNSIGNED NOT NULL DEFAULT 0,
 dinner_qty INT UNSIGNED NOT NULL DEFAULT 0,
 amount_paise INT UNSIGNED NOT NULL,
 payment_status ENUM('PENDING','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 KEY idx_family_payment_status(payment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE payments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 family_id BIGINT UNSIGNED NOT NULL,
 razorpay_order_id VARCHAR(64) NOT NULL UNIQUE,
 razorpay_payment_id VARCHAR(64) UNIQUE,
 amount_paise INT UNSIGNED NOT NULL,
 currency CHAR(3) NOT NULL DEFAULT 'INR',
 status ENUM('CREATED','CAPTURED','FAILED','REFUNDED') NOT NULL DEFAULT 'CREATED',
 signature_verified TINYINT(1) NOT NULL DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_pay_family FOREIGN KEY(family_id) REFERENCES families(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE passes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 family_id BIGINT UNSIGNED NOT NULL UNIQUE,
 pass_number VARCHAR(30) NOT NULL UNIQUE,
 lunch_token_hash CHAR(64) UNIQUE,
 dinner_token_hash CHAR(64) UNIQUE,
 status ENUM('ISSUED','CANCELLED') NOT NULL DEFAULT 'ISSUED',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_pass_family FOREIGN KEY(family_id) REFERENCES families(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE meal_transactions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 pass_id BIGINT UNSIGNED NOT NULL,
 family_id BIGINT UNSIGNED NOT NULL,
 meal_type ENUM('LUNCH','DINNER') NOT NULL,
 quantity INT UNSIGNED NOT NULL,
 volunteer_name VARCHAR(120) NULL,
 redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY idx_meal_pass_type(pass_id,meal_type),
 CONSTRAINT fk_meal_pass FOREIGN KEY(pass_id) REFERENCES passes(id),
 CONSTRAINT fk_meal_family FOREIGN KEY(family_id) REFERENCES families(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Member directory imported from the Samaj directory form.
-- These tables are separate from the event-registration `families` table.
CREATE TABLE directory_families (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 sheet_row INT UNSIGNED NULL,
 village VARCHAR(100) NOT NULL,
 head_name VARCHAR(200) NOT NULL,
 mobile VARCHAR(100) NULL,
 address VARCHAR(400) NULL,
 occupation VARCHAR(400) NULL,
 education VARCHAR(255) NULL,
 date_of_birth DATE NULL,
 dob_text VARCHAR(40) NULL,
 marital_status VARCHAR(40) NULL,
 photo_id VARCHAR(128) NULL,
 photo_url VARCHAR(500) NULL,
 submitted_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY idx_directory_family_village(village),
 KEY idx_directory_family_head(head_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE directory_members (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 family_id BIGINT UNSIGNED NOT NULL,
 member_order TINYINT UNSIGNED NOT NULL,
 is_head TINYINT(1) NOT NULL DEFAULT 0,
 full_name VARCHAR(200) NOT NULL,
 relation_en VARCHAR(80) NULL,
 relation_gu VARCHAR(80) NULL,
 mobile VARCHAR(100) NULL,
 date_of_birth DATE NULL,
 dob_text VARCHAR(40) NULL,
 marital_status VARCHAR(40) NULL,
 education VARCHAR(255) NULL,
 occupation VARCHAR(400) NULL,
 KEY idx_directory_member_family(family_id),
 KEY idx_directory_member_name(full_name),
 CONSTRAINT fk_directory_member_family FOREIGN KEY(family_id) REFERENCES directory_families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
