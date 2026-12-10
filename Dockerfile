FROM nginx:1.27-alpine

# Remove default nginx static files
RUN rm -rf /usr/share/nginx/html/*

# Copy Cloud Run nginx template (uses $PORT, defaults to 8080)
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Copy site assets
COPY index.html /usr/share/nginx/html/
COPY presentation.html /usr/share/nginx/html/
COPY styles.css /usr/share/nginx/html/
COPY app.js /usr/share/nginx/html/
COPY media /usr/share/nginx/html/media
COPY thumbnails /usr/share/nginx/html/thumbnails

ENV PORT=8080
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
