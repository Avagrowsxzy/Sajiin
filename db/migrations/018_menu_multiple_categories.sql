CREATE TABLE IF NOT EXISTS menu_categories (
  menu_id CHAR(36) NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (menu_id, category_id),
  KEY idx_menu_categories_category (category_id),
  CONSTRAINT fk_menu_categories_menu
    FOREIGN KEY (menu_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_menu_categories_category
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO menu_categories (menu_id, category_id)
SELECT id, category_id FROM menu_items;

GRANT SELECT, INSERT, UPDATE, DELETE ON foodorder.menu_categories TO 'app_rw'@'localhost', 'app_rw'@'127.0.0.1';
