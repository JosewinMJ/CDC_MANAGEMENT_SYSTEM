# Stage 1: Build React 3-Portal SPA (Student, Guide, Admin)
FROM node:20-alpine AS frontend
WORKDIR /frontend
COPY cdc-portal/package*.json ./
RUN npm ci
COPY cdc-portal/ ./
RUN npm run build

# Stage 2: PHP 8.2 + Apache Production Runtime for Laravel 12
FROM php:8.2-apache

RUN apt-get update && apt-get install -y --no-install-recommends \
    git unzip ca-certificates libzip-dev libxml2-dev libonig-dev \
  && docker-php-ext-install pdo_mysql zip mbstring xml bcmath opcache pcntl \
  && a2enmod rewrite headers \
  && rm -rf /var/lib/apt/lists/*

# Enable PHP OPcache in production
RUN { \
    echo 'opcache.enable=1'; \
    echo 'opcache.memory_consumption=128'; \
    echo 'opcache.interned_strings_buffer=16'; \
    echo 'opcache.max_accelerated_files=10000'; \
    echo 'opcache.validate_timestamps=0'; \
  } > /usr/local/etc/php/conf.d/opcache-recommended.ini

ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri -e 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/*.conf \
  && sed -ri -e 's!/var/www/!/var/www/html/public!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf \
  && sed -ri -e 's/AllowOverride None/AllowOverride All/g' /etc/apache2/apache2.conf

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html
COPY backend/ ./
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader

# Copy built frontend SPA into Laravel public/ without clobbering index.php/.htaccess
RUN rm -rf public/assets && mkdir -p public/assets
COPY --from=frontend /frontend/dist/ /tmp/spa/
RUN cp /tmp/spa/index.html public/spa.html \
  && cp -r /tmp/spa/assets/* public/assets/ \
  && cp -f /tmp/spa/*.png /tmp/spa/*.ico /tmp/spa/*.svg public/ 2>/dev/null || true \
  && rm -rf /tmp/spa

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
  && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
