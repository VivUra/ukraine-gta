<template>
  <article class="news-card">
    <div class="card-image-wrapper">
      <img
        v-if="image"
        :src="image"
        :alt="title"
        loading="lazy"
        class="card-image"
      />
      <div v-else class="card-image-placeholder">
        <span>♞</span>
      </div>
    </div>

    <div class="card-content">
      <h3 class="card-title">{{ title }}</h3>
      <p class="card-description">{{ description }}</p>

      <div class="card-footer">
        <span class="card-date">{{ date }}</span>
        <a
          v-if="link && link !== '#'"
          :href="link"
          class="card-link"
          target="_blank"
          rel="noopener noreferrer"
        >
          Детальніше →
        </a>
        <button
          v-else
          type="button"
          class="card-link-btn"
          @click="$emit('open-news')"
        >
          Детальніше →
        </button>
      </div>
    </div>
  </article>
</template>

<script setup>
defineProps({
  image: { type: String, default: '' },
  title: { type: String, required: true },
  description: { type: String, required: true },
  date: { type: String, required: true },
  link: { type: String, default: '#' }
})

defineEmits(['open-news'])
</script>

<style scoped>
.news-card {
  flex: 0 0 290px;
  background-color: #262421;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border: 1px solid #3c3a37;
  user-select: none;
  scroll-snap-align: start;
  transition: border-color 0.25s ease, transform 0.25s ease;
}

.news-card:hover {
  border-color: #81b64c;
  transform: translateY(-3px);
}

.card-image-wrapper {
  width: 100%;
  height: 165px;
  overflow: hidden;
  background-color: #1a1917;
  flex-shrink: 0;
  border-bottom: 1px solid #312e2b;
}

.card-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s ease;
}

.news-card:hover .card-image {
  transform: scale(1.05);
}

.card-image-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 52px;
  color: #81b64c;
  background: radial-gradient(circle at center, #2b2926 0%, #1a1917 100%);
}

.card-content {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  flex-grow: 1;
}

.card-title {
  font-size: 16px;
  font-weight: 800;
  color: #ffffff;
  margin: 0 0 10px 0;
  line-height: 1.35;
}

.card-description {
  font-size: 13.5px;
  color: #bababa;
  line-height: 1.55;
  margin: 0 0 18px 0;
  flex-grow: 1;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid #312e2b;
}

.card-date {
  font-size: 12.5px;
  color: #989795;
  font-weight: 600;
}

.card-link,
.card-link-btn {
  background: none;
  border: none;
  padding: 0;
  font-size: 13px;
  color: #81b64c;
  text-decoration: none;
  font-weight: 700;
  cursor: pointer;
  transition: color 0.2s ease;
}

.card-link:hover,
.card-link-btn:hover {
  color: #95bb4a;
}

@media (max-width: 768px) {
  .news-card {
    flex: 0 0 265px;
  }

  .card-image-wrapper {
    height: 145px;
  }

  .card-content {
    padding: 15px 16px;
  }
}
</style>