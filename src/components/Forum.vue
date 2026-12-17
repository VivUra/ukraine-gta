<template>
  <section class="forum-page">
    <div class="container">
      <!-- ЕКРАН БЛОКУВАННЯ -->
      <div v-if="isCurrentUserBanned" class="banned-screen-wrapper">
        <div class="breadcrumbs">
          <span class="crumb-current">
            <Icon icon="majesticons:home" class="crumb-home-icon" /> Шаховий форум
          </span>
        </div>

        <div class="ban-alert-top">
          Отакої! Доступ до форуму тимчасово обмежено.
        </div>

        <div class="ban-main-card">
          <Icon icon="mdi:cancel" class="ban-big-icon" />
          <h1 class="ban-red-title">Доступ до форуму обмежено через блокування</h1>
          <p class="ban-details-text">
            Причина блокування:
            <strong>{{ currentUser.banReason }}</strong>.
            Закінчується:
            <strong>{{ formatPunishDate(currentUser.banUntil) }}</strong>.
          </p>
        </div>
      </div>

      <!-- ОСНОВНИЙ ФОРУМ -->
      <template v-else>
        <UserProfileView
          v-if="viewedProfileNick"
          :nickname="viewedProfileNick"
          :initial-tab="viewedProfileTab"
          @close="viewedProfileNick = null"
          @open-profile="(nick) => openUserProfile(nick, 'wall')"
          @go-to-topic="jumpToTopicFromProfile"
        />

        <template v-else>
          <div class="breadcrumbs">
            <span @click="goHome" class="crumb-link">
              <Icon icon="majesticons:home" class="crumb-home-icon" /> Шаховий форум
            </span>

            <template v-for="node in breadcrumbNodes" :key="node.id">
              <span class="crumb-sep">›</span>
              <span
                class="crumb-link"
                :class="{ 'crumb-current': !activeTopic && node.id === activeNode?.id }"
                @click="openNode(node)"
              >
                {{ node.title }}
              </span>
            </template>

            <template v-if="activeTopic">
              <span class="crumb-sep">›</span>
              <span class="crumb-current">{{ activeTopic.title }}</span>
            </template>
          </div>

          <!-- ВЕРХНЯ ПАНЕЛЬ РОЗДІЛУ -->
          <div v-if="!activeTopic" class="forum-top-bar">
            <div>
              <h1 class="forum-title">
                {{ activeNode ? activeNode.title : 'Шаховий форум Chess.ua' }}
              </h1>
              <p v-if="activeNode?.description" class="forum-subtitle">
                {{ activeNode.description }}
              </p>
            </div>

            <div class="admin-controls">
              <button
                v-if="activeNode && canConfigureNodes"
                type="button"
                class="btn-admin-secondary"
                @click="openEditNodeModal(activeNode)"
              >
                <Icon icon="mdi:cog-outline" /> Налаштування розділу
              </button>

              <button
                v-if="activeNode && canConfigureNodes"
                type="button"
                class="btn-delete-small"
                @click="handleDeleteNode(activeNode.id)"
              >
                <Icon icon="mdi:trash-can-outline" /> Видалити розділ
              </button>

              <button
                v-if="canCreateSubforumHere"
                type="button"
                class="btn-admin-secondary"
                @click="openCreateNodeModal"
              >
                <Icon icon="mdi:folder-plus-outline" />
                {{ activeNode ? '+ Створити підрозділ' : '+ Створити розділ' }}
              </button>

              <button
                v-if="activeNode && canCreateTopicHere"
                type="button"
                class="btn-admin-primary"
                @click="isQuickTopicOpen = !isQuickTopicOpen"
              >
                <Icon icon="mdi:square-edit-outline" /> Створити тему
              </button>
            </div>
          </div>

          <div v-if="isForumLoading" class="empty-state">
            Завантаження обговорень...
          </div>

          <!-- СТОРІНКА ВІДКРИТОЇ ТЕМИ -->
          <div v-else-if="activeTopic" class="thread-view">
            <div class="thread-header-block">
              <div class="thread-title-line">
                <span
                  v-if="activeTopic.prefix"
                  class="topic-prefix large-prefix"
                  :class="getPrefixClass(activeTopic.prefix)"
                >
                  {{ activeTopic.prefix }}
                </span>
                <h1 class="thread-main-title">{{ activeTopic.title }}</h1>
              </div>

              <div class="thread-submeta">
                <span class="clickable-profile" @click="openUserProfile(activeTopic.author)">
                  <Icon icon="mdi:account" /> {{ activeTopic.author }}
                </span>
                <span>•</span>
                <span><Icon icon="mdi:clock-outline" /> {{ activeTopic.dateText }}</span>

                <div v-if="canEditTopic(activeTopic) || canDeleteTopic(activeTopic)" class="topic-manage-bar">
                  <button
                    v-if="canEditTopic(activeTopic)"
                    type="button"
                    class="btn-topic-tool"
                    @click="openEditTopicModal(activeTopic)"
                  >
                    <Icon icon="mdi:pencil-outline" /> Редагувати / Тег
                  </button>

                  <button
                    v-if="canPinTopics"
                    type="button"
                    class="btn-topic-tool"
                    :class="{ 'tool-active': activeTopic.isPinned }"
                    @click="toggleTopicPin(activeTopic)"
                  >
                    <Icon icon="mdi:pin" />
                    {{ activeTopic.isPinned ? 'Відкріпити' : 'Закріпити вгорі' }}
                  </button>

                  <button
                    v-if="canDeleteTopic(activeTopic)"
                    type="button"
                    class="btn-delete-small"
                    @click="handleDeleteTopic(activeTopic.id)"
                  >
                    Видалити тему
                  </button>
                </div>
              </div>

              <div v-if="activeTopic.isLocked" class="locked-banner">
                <Icon icon="mdi:lock-outline" /> Тему закрито для нових відповідей.
              </div>
            </div>

            <!-- ГОЛОВНИЙ ДОПИС -->
            <div class="post-card">
              <aside class="post-author-sidebar">
                <div
                  class="author-avatar clickable-profile"
                  @click="openUserProfile(activeTopic.author)"
                >
                  <img
                    v-if="getUserAvatar(activeTopic.author, activeTopic.authorAvatar)"
                    :src="getUserAvatar(activeTopic.author, activeTopic.authorAvatar)"
                    alt="Avatar"
                  />
                  <span v-else>{{ activeTopic.author.charAt(0).toUpperCase() }}</span>
                </div>

                <div
                  class="author-name clickable-profile"
                  @click="openUserProfile(activeTopic.author)"
                >
                  {{ activeTopic.author }}
                </div>

                <div class="author-elo-badge">
                  ♞ {{ getUserElo(activeTopic.author) }} Elo
                </div>

                <div v-if="getUserTitle(activeTopic.author)" class="author-custom-title">
                  {{ getUserTitle(activeTopic.author) }}
                </div>

                <!-- УСІ РОЛІ АВТОРА -->
                <div class="ugta-roles-stack">
                  <span
                    v-for="r in getUserRoles(activeTopic.author, activeTopic.authorRole)"
                    :key="r.id"
                    class="ugta-role-banner"
                    :class="r.cssClass"
                  >
                    {{ r.label }}
                  </span>
                </div>

                <div
                  v-if="getUserExtraBadges(activeTopic.author).length > 0"
                  class="ugta-extra-badges-list"
                >
                  <span
                    v-for="badge in getUserExtraBadges(activeTopic.author)"
                    :key="badge.id"
                    class="ugta-extra-badge"
                    :class="badge.cssClass"
                  >
                    {{ badge.label }}
                  </span>
                </div>
              </aside>

              <div class="post-body">
                <div class="post-top-meta">
                  <span>{{ activeTopic.dateText }}</span>
                  <div class="post-right-actions">
                    <button
                      v-if="canEditTopic(activeTopic)"
                      type="button"
                      class="btn-edit-inline"
                      @click="openEditTopicModal(activeTopic)"
                    >
                      <Icon icon="mdi:pencil" /> Редагувати
                    </button>
                    <span class="post-number">#1</span>
                  </div>
                </div>

                <div
                  class="post-content formatted-content"
                  v-html="renderBbCodeHtml(activeTopic.content)"
                ></div>

                <!-- ПАНЕЛЬ РЕАКЦІЙ ГОЛОВНОГО ДОПИСУ -->
                <div class="post-reactions-footer">
                  <div v-if="(activeTopic.reactions || []).length > 0" class="reactions-summary-pill">
                    <span class="reaction-emojis-stack">
                      <span v-for="em in getUniqueEmojis(activeTopic.reactions)" :key="em">{{ em }}</span>
                    </span>
                    <span class="reaction-names-text">
                      {{ formatReactionsSummary(activeTopic.reactions) }}
                    </span>
                  </div>

                  <div
                    v-if="currentUser && activeTopic.author?.toLowerCase() !== currentUser.nickname?.toLowerCase()"
                    class="like-action-wrapper"
                  >
                    <div class="reaction-picker-popup">
                      <button
                        v-for="r in REACTION_TYPES"
                        :key="r.id"
                        type="button"
                        class="reaction-emoji-btn"
                        :title="r.label"
                        @click="handleReact('topics', activeTopic.id, r.id)"
                      >
                        {{ r.emoji }}
                      </button>
                    </div>

                    <button
                      type="button"
                      class="btn-like-post"
                      :class="{ liked: Boolean(getMyReaction(activeTopic.reactions)) }"
                      @click="handleReact('topics', activeTopic.id, getMyReaction(activeTopic.reactions)?.type || 'like')"
                    >
                      <template v-if="getMyReaction(activeTopic.reactions)">
                        <span>{{ getReactionMeta(getMyReaction(activeTopic.reactions).type).emoji }}</span>
                        <span>{{ getReactionMeta(getMyReaction(activeTopic.reactions).type).label }}</span>
                      </template>
                      <template v-else>
                        <Icon icon="mdi:thumb-up-outline" />
                        <span>Вподобати</span>
                      </template>
                    </button>
                  </div>
                </div>

                <div v-if="activeTopic.editedText" class="edited-note">
                  Останнє редагування: {{ activeTopic.editedText }}
                </div>

                <div v-if="getUserSignature(activeTopic.author)" class="post-signature">
                  {{ getUserSignature(activeTopic.author) }}
                </div>
              </div>
            </div>

            <!-- ВІДПОВІДІ У ТЕМІ -->
            <div
              v-for="(reply, index) in currentTopicReplies"
              :key="reply.id"
              class="post-card"
            >
              <aside class="post-author-sidebar">
                <div
                  class="author-avatar secondary-avatar clickable-profile"
                  @click="openUserProfile(reply.author)"
                >
                  <img
                    v-if="getUserAvatar(reply.author, reply.authorAvatar)"
                    :src="getUserAvatar(reply.author, reply.authorAvatar)"
                    alt="Avatar"
                  />
                  <span v-else>{{ reply.author.charAt(0).toUpperCase() }}</span>
                </div>

                <div
                  class="author-name clickable-profile"
                  @click="openUserProfile(reply.author)"
                >
                  {{ reply.author }}
                </div>

                <div class="author-elo-badge">
                  ♞ {{ getUserElo(reply.author) }} Elo
                </div>

                <div v-if="getUserTitle(reply.author)" class="author-custom-title">
                  {{ getUserTitle(reply.author) }}
                </div>

                <!-- УСІ РОЛІ АВТОРА ВІДПОВІДІ -->
                <div class="ugta-roles-stack">
                  <span
                    v-for="r in getUserRoles(reply.author, reply.authorRole)"
                    :key="r.id"
                    class="ugta-role-banner"
                    :class="r.cssClass"
                  >
                    {{ r.label }}
                  </span>
                </div>

                <div
                  v-if="getUserExtraBadges(reply.author).length > 0"
                  class="ugta-extra-badges-list"
                >
                  <span
                    v-for="badge in getUserExtraBadges(reply.author)"
                    :key="badge.id"
                    class="ugta-extra-badge"
                    :class="badge.cssClass"
                  >
                    {{ badge.label }}
                  </span>
                </div>
              </aside>

              <div class="post-body">
                <div class="post-top-meta">
                  <span>{{ reply.dateText }}</span>
                  <div class="post-right-actions">
                    <button
                      v-if="canEditReply(reply)"
                      type="button"
                      class="btn-edit-inline"
                      @click="openEditReplyModal(reply)"
                    >
                      <Icon icon="mdi:pencil" /> Редагувати
                    </button>
                    <button
                      v-if="canDeleteReply(reply)"
                      type="button"
                      class="btn-delete-tiny"
                      @click="handleDeleteReply(reply.id)"
                    >
                      Видалити
                    </button>
                    <span class="post-number">#{{ index + 2 }}</span>
                  </div>
                </div>

                <div
                  class="post-content formatted-content"
                  v-html="renderBbCodeHtml(reply.content)"
                ></div>

                <div v-if="reply.editedText" class="edited-note">
                  Останнє редагування: {{ reply.editedText }}
                </div>

                <div class="post-reactions-footer">
                  <div v-if="(reply.reactions || []).length > 0" class="reactions-summary-pill">
                    <span class="reaction-emojis-stack">
                      <span v-for="em in getUniqueEmojis(reply.reactions)" :key="em">{{ em }}</span>
                    </span>
                    <span class="reaction-names-text">
                      {{ formatReactionsSummary(reply.reactions) }}
                    </span>
                  </div>

                  <div
                    v-if="currentUser && reply.author?.toLowerCase() !== currentUser.nickname?.toLowerCase()"
                    class="like-action-wrapper"
                  >
                    <div class="reaction-picker-popup">
                      <button
                        v-for="r in REACTION_TYPES"
                        :key="r.id"
                        type="button"
                        class="reaction-emoji-btn"
                        :title="r.label"
                        @click="handleReact('replies', reply.id, r.id)"
                      >
                        {{ r.emoji }}
                      </button>
                    </div>

                    <button
                      type="button"
                      class="btn-like-post"
                      :class="{ liked: Boolean(getMyReaction(reply.reactions)) }"
                      @click="handleReact('replies', reply.id, getMyReaction(reply.reactions)?.type || 'like')"
                    >
                      <template v-if="getMyReaction(reply.reactions)">
                        <span>{{ getReactionMeta(getMyReaction(reply.reactions).type).emoji }}</span>
                        <span>{{ getReactionMeta(getMyReaction(reply.reactions).type).label }}</span>
                      </template>
                      <template v-else>
                        <Icon icon="mdi:thumb-up-outline" />
                        <span>Вподобати</span>
                      </template>
                    </button>
                  </div>
                </div>

                <div v-if="getUserSignature(reply.author)" class="post-signature">
                  {{ getUserSignature(reply.author) }}
                </div>
              </div>
            </div>

            <!-- ФОРМА ВІДПОВІДІ -->
            <div
              v-if="currentUser && !isCurrentUserMuted && (!activeTopic.isLocked || canPinTopics)"
              class="reply-box"
            >
              <div
                class="reply-avatar clickable-profile"
                @click="openUserProfile(currentUser.nickname)"
              >
                <img v-if="currentUser.avatarUrl" :src="currentUser.avatarUrl" alt="Avatar" />
                <span v-else>{{ currentUser.nickname.charAt(0).toUpperCase() }}</span>
              </div>
              <form @submit.prevent="handleSendReply" class="reply-form">
                <RichTextEditor
                  v-model="replyText"
                  :rows="5"
                  placeholder="Напишіть свою відповідь або розбір партії..."
                />
                <div class="reply-actions">
                  <button type="submit" class="btn-admin-primary">
                    <Icon icon="mdi:reply" /> Відповісти
                  </button>
                </div>
              </form>
            </div>

            <div v-else-if="currentUser && isCurrentUserMuted" class="mute-warning-banner">
              <Icon icon="mdi:volume-off" />
              <span>
                Вам видано мут. Причина:
                <strong>{{ currentUser.muteReason }}</strong>. Закінчується:
                <strong>{{ formatPunishDate(currentUser.muteUntil) }}</strong>.
              </span>
            </div>
          </div>

          <!-- СПИСОК РОЗДІЛІВ, ПІДРОЗДІЛІВ ТА ТЕМ -->
          <template v-else>
            <div v-if="activeNode && currentUser && isCurrentUserMuted" class="mute-warning-banner mb-16">
              <Icon icon="mdi:volume-off" />
              <span>
                Вам видано мут. Причина: <strong>{{ currentUser.muteReason }}</strong>.
                Закінчується: <strong>{{ formatPunishDate(currentUser.muteUntil) }}</strong>.
              </span>
            </div>

            <div v-if="childNodes.length > 0" class="sections-list">
              <div
                v-for="node in childNodes"
                :key="node.id"
                class="section-card"
              >
                <div class="section-main">
                  <div class="section-icon" @click="openNode(node)">
                    <Icon icon="mdi:chess-knight" />
                  </div>

                  <div class="section-info">
                    <h3 class="section-name" @click="openNode(node)">
                      {{ node.title }}
                    </h3>
                    <p v-if="node.description" class="section-desc">
                      {{ node.description }}
                    </p>

                    <div v-if="canConfigureNodes" class="node-perms-tags">
                      <span class="perm-pill">
                        Підрозділи:
                        <strong>
                          {{ node.allowSubforums === false ? 'Заборонено' : `від ${getLevelLabel(node.minSubforumLevel ?? 10)}` }}
                        </strong>
                      </span>
                      <span class="perm-pill">
                        Теми:
                        <strong>
                          {{ node.allowTopics === false ? 'Заборонено' : `від ${getLevelLabel(node.minTopicLevel ?? 1)}` }}
                        </strong>
                      </span>
                    </div>

                    <div v-if="getDirectChildren(node.id).length > 0" class="subforums-grid">
                      <button
                        v-for="sub in getDirectChildren(node.id)"
                        :key="sub.id"
                        type="button"
                        class="subforum-link-btn"
                        @click.stop="openNode(sub)"
                      >
                        <Icon icon="mdi:message-text-outline" class="sub-icon" />
                        {{ sub.title }}
                      </button>
                    </div>
                  </div>
                </div>

                <div class="section-stats">
                  <div class="stat-box">
                    <span class="stat-label">ТЕМИ</span>
                    <span class="stat-val">{{ getTotalTopicsCount(node.id) }}</span>
                  </div>

                  <div class="stat-box">
                    <span class="stat-label">ДОПИСИ</span>
                    <span class="stat-val">{{ getTotalPostsCount(node.id) }}</span>
                  </div>

                  <div class="last-post-box">
                    <template v-if="getLatestNodeTopic(node.id)">
                      <div
                        class="last-post-title clickable"
                        @click="openTopic(getLatestNodeTopic(node.id))"
                      >
                        <span
                          v-if="getLatestNodeTopic(node.id).prefix"
                          class="topic-prefix"
                          :class="getPrefixClass(getLatestNodeTopic(node.id).prefix)"
                        >
                          {{ getLatestNodeTopic(node.id).prefix }}
                        </span>
                        {{ getLatestNodeTopic(node.id).title }}
                      </div>
                      <div class="last-post-meta">
                        {{ getLatestNodeTopic(node.id).dateText }} •
                        <span
                          class="author-nick clickable-profile"
                          @click.stop="openUserProfile(getLatestNodeTopic(node.id).author)"
                        >
                          {{ getLatestNodeTopic(node.id).author }}
                        </span>
                      </div>
                    </template>
                    <span v-else class="no-posts">Немає дописів</span>
                  </div>

                  <div v-if="canConfigureNodes" class="node-admin-btns">
                    <button
                      type="button"
                      class="btn-row-icon"
                      title="Редагувати розділ та права"
                      @click.stop="openEditNodeModal(node)"
                    >
                      <Icon icon="mdi:cog-outline" />
                    </button>
                    <button
                      type="button"
                      class="btn-delete-icon"
                      title="Видалити розділ"
                      @click.stop="handleDeleteNode(node.id)"
                    >
                      <Icon icon="mdi:trash-can-outline" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- ШВИДКЕ СТВОРЕННЯ ТЕМИ -->
            <div v-if="activeNode && canCreateTopicHere" class="quick-thread-box">
              <div
                class="qt-avatar clickable-profile"
                @click="openUserProfile(currentUser.nickname)"
              >
                <img v-if="currentUser?.avatarUrl" :src="currentUser.avatarUrl" alt="Avatar" />
                <span v-else>{{ currentUser?.nickname?.charAt(0).toUpperCase() }}</span>
              </div>

              <form @submit.prevent="handleCreateTopic" class="qt-form">
                <div class="qt-title-row">
                  <select v-model="newTopicPrefix" class="qt-prefix-select">
                    <option value="">Без тегу</option>
                    <option v-for="tag in TOPIC_PREFIXES" :key="tag" :value="tag">
                      {{ tag }}
                    </option>
                  </select>

                  <input
                    v-model="newTopicTitle"
                    type="text"
                    class="qt-title-input"
                    placeholder="Заголовок обговорення (наприклад: Розбір Сицилійського захисту)"
                    @focus="isQuickTopicOpen = true"
                    required
                  />
                </div>

                <div v-if="isQuickTopicOpen || newTopicTitle.length > 0" class="qt-editor-collapse">
                  <RichTextEditor
                    v-model="newTopicContent"
                    :rows="7"
                    placeholder="Текст публікації або PGN партії..."
                  />

                  <div class="qt-footer">
                    <div class="qt-checkboxes">
                      <label v-if="canPinTopics" class="qt-lock-check">
                        <input type="checkbox" v-model="newTopicPinned" />
                        <span>Закріпити вгорі</span>
                      </label>

                      <label v-if="canPinTopics" class="qt-lock-check">
                        <input type="checkbox" v-model="newTopicLocked" />
                        <span>Закрити для відповідей</span>
                      </label>
                    </div>

                    <div class="qt-submit-group">
                      <button
                        type="button"
                        class="btn-qt-cancel"
                        @click="isQuickTopicOpen = false"
                      >
                        Згорнути
                      </button>
                      <button type="submit" class="btn-qt-submit">
                        <Icon icon="mdi:square-edit-outline" /> Створити тему
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>

            <!-- СПИСОК ТЕМ У РОЗДІЛІ -->
            <div v-if="activeNode" class="threads-table-wrapper">
              <div v-if="currentNodeTopics.length === 0 && childNodes.length === 0" class="empty-state">
                У цьому розділі ще немає тем.
              </div>

              <div v-if="currentNodeTopics.length > 0" class="threads-container">
                <div
                  v-for="topic in pinnedNodeTopics"
                  :key="topic.id"
                  class="thread-row pinned-row"
                  @click="openTopic(topic)"
                >
                  <div class="thread-row-left">
                    <div
                      class="thread-avatar clickable-profile"
                      @click.stop="openUserProfile(topic.author)"
                    >
                      <img
                        v-if="getUserAvatar(topic.author, topic.authorAvatar)"
                        :src="getUserAvatar(topic.author, topic.authorAvatar)"
                        alt="Avatar"
                      />
                      <span v-else>{{ topic.author.charAt(0).toUpperCase() }}</span>
                    </div>

                    <div class="thread-row-info">
                      <div class="thread-row-title">
                        <span
                          v-if="topic.prefix"
                          class="topic-prefix"
                          :class="getPrefixClass(topic.prefix)"
                        >
                          {{ topic.prefix }}
                        </span>
                        <span class="thread-link-text">{{ topic.title }}</span>
                        <Icon icon="mdi:pin" class="pin-icon" title="Закріплена тема" />
                        <Icon v-if="topic.isLocked" icon="mdi:lock" class="lock-icon" />
                      </div>
                      <div class="thread-row-meta">
                        <span
                          class="author-nick clickable-profile"
                          @click.stop="openUserProfile(topic.author)"
                        >
                          {{ topic.author }}
                        </span>
                        - {{ topic.dateText }}
                      </div>
                    </div>
                  </div>

                  <div class="thread-row-right">
                    <div class="thread-counters">
                      <div>Відповіді: <strong>{{ getTopicRepliesCount(topic.id) }}</strong></div>
                      <div class="views-text">Перегляди: {{ topic.views || 1 }}</div>
                    </div>

                    <div v-if="canEditTopic(topic) || canDeleteTopic(topic)" class="row-quick-actions" @click.stop>
                      <button
                        v-if="canEditTopic(topic)"
                        type="button"
                        class="btn-row-icon"
                        title="Редагувати тему / тег"
                        @click="openEditTopicModal(topic)"
                      >
                        <Icon icon="mdi:pencil-outline" />
                      </button>
                      <button
                        v-if="canPinTopics"
                        type="button"
                        class="btn-row-icon active-pin"
                        title="Відкріпити тему"
                        @click="toggleTopicPin(topic)"
                      >
                        <Icon icon="mdi:pin-off-outline" />
                      </button>
                      <button
                        v-if="canDeleteTopic(topic)"
                        type="button"
                        class="btn-delete-icon"
                        title="Видалити тему"
                        @click="handleDeleteTopic(topic.id)"
                      >
                        <Icon icon="mdi:trash-can-outline" />
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  v-if="pinnedNodeTopics.length > 0 && regularNodeTopics.length > 0"
                  class="pinned-divider"
                ></div>

                <div
                  v-for="topic in regularNodeTopics"
                  :key="topic.id"
                  class="thread-row"
                  @click="openTopic(topic)"
                >
                  <div class="thread-row-left">
                    <div
                      class="thread-avatar clickable-profile"
                      @click.stop="openUserProfile(topic.author)"
                    >
                      <img
                        v-if="getUserAvatar(topic.author, topic.authorAvatar)"
                        :src="getUserAvatar(topic.author, topic.authorAvatar)"
                        alt="Avatar"
                      />
                      <span v-else>{{ topic.author.charAt(0).toUpperCase() }}</span>
                    </div>

                    <div class="thread-row-info">
                      <div class="thread-row-title">
                        <span
                          v-if="topic.prefix"
                          class="topic-prefix"
                          :class="getPrefixClass(topic.prefix)"
                        >
                          {{ topic.prefix }}
                        </span>
                        <span class="thread-link-text">{{ topic.title }}</span>
                        <Icon v-if="topic.isLocked" icon="mdi:lock" class="lock-icon" />
                      </div>
                      <div class="thread-row-meta">
                        <span
                          class="author-nick clickable-profile"
                          @click.stop="openUserProfile(topic.author)"
                        >
                          {{ topic.author }}
                        </span>
                        - {{ topic.dateText }}
                      </div>
                    </div>
                  </div>

                  <div class="thread-row-right">
                    <div class="thread-counters">
                      <div>Відповіді: <strong>{{ getTopicRepliesCount(topic.id) }}</strong></div>
                      <div class="views-text">Перегляди: {{ topic.views || 1 }}</div>
                    </div>

                    <div v-if="canEditTopic(topic) || canDeleteTopic(topic)" class="row-quick-actions" @click.stop>
                      <button
                        v-if="canEditTopic(topic)"
                        type="button"
                        class="btn-row-icon"
                        title="Редагувати тему / тег"
                        @click="openEditTopicModal(topic)"
                      >
                        <Icon icon="mdi:pencil-outline" />
                      </button>
                      <button
                        v-if="canPinTopics"
                        type="button"
                        class="btn-row-icon"
                        title="Закріпити вгорі"
                        @click="toggleTopicPin(topic)"
                      >
                        <Icon icon="mdi:pin-outline" />
                      </button>
                      <button
                        v-if="canDeleteTopic(topic)"
                        type="button"
                        class="btn-delete-icon"
                        title="Видалити тему"
                        @click="handleDeleteTopic(topic.id)"
                      >
                        <Icon icon="mdi:trash-can-outline" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-else-if="childNodes.length === 0" class="empty-state">
              Розділів поки що немає.
              <span v-if="canConfigureNodes">Натисніть «+ Створити розділ», щоб почати.</span>
            </div>
          </template>
        </template>
      </template>
    </div>

    <!-- МОДАЛКА РЕДАГУВАННЯ ПУБЛІКАЦІЇ -->
    <div v-if="isEditModalOpen" class="modal-overlay" @click.self="isEditModalOpen = false">
      <div class="modal-card large-modal">
        <h3>Редагування публікації</h3>

        <form @submit.prevent="handleSaveEditedTopic" class="admin-form">
          <div class="form-row-2">
            <div>
              <label>Тег (префікс теми)</label>
              <select v-model="editForm.prefix">
                <option value="">Без тегу</option>
                <option v-for="tag in TOPIC_PREFIXES" :key="tag" :value="tag">
                  {{ tag }}
                </option>
              </select>
            </div>

            <div>
              <label>Заголовок теми *</label>
              <input v-model="editForm.title" type="text" required />
            </div>
          </div>

          <label>Текст публікації *</label>
          <RichTextEditor v-model="editForm.content" :rows="9" />

          <div class="edit-toggles-row">
            <label v-if="canPinTopics" class="checkbox-label">
              <input type="checkbox" v-model="editForm.isPinned" />
              Закріпити публікацію вгорі розділу
            </label>

            <label v-if="canPinTopics" class="checkbox-label">
              <input type="checkbox" v-model="editForm.isLocked" />
              Закрити тему для нових відповідей
            </label>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-cancel" @click="isEditModalOpen = false">
              Скасувати
            </button>
            <button type="submit" class="btn-save">Зберегти зміни</button>
          </div>
        </form>
      </div>
    </div>

    <!-- МОДАЛКА РЕДАГУВАННЯ ВІДПОВІДІ -->
    <div v-if="isReplyEditModalOpen" class="modal-overlay" @click.self="isReplyEditModalOpen = false">
      <div class="modal-card large-modal">
        <h3>Редагування відповіді</h3>

        <form @submit.prevent="handleSaveEditedReply" class="admin-form">
          <label>Текст відповіді *</label>
          <RichTextEditor v-model="replyEditForm.content" :rows="7" />

          <div class="modal-actions">
            <button type="button" class="btn-cancel" @click="isReplyEditModalOpen = false">
              Скасувати
            </button>
            <button type="submit" class="btn-save">Зберегти відповідь</button>
          </div>
        </form>
      </div>
    </div>

    <!-- МОДАЛКА СТВОРЕННЯ АБО РЕДАГУВАННЯ РОЗДІЛУ -->
    <div v-if="isNodeModalOpen" class="modal-overlay" @click.self="isNodeModalOpen = false">
      <div class="modal-card node-settings-modal">
        <h3>
          {{
            nodeForm.isEdit
              ? `Налаштування розділу «${nodeForm.title}»`
              : activeNode
                ? `Новий підрозділ у «${activeNode.title}»`
                : 'Новий розділ шахового форуму'
          }}
        </h3>

        <form @submit.prevent="handleSaveNode" class="admin-form">
          <label>Назва розділу *</label>
          <input
            v-model="nodeForm.title"
            type="text"
            placeholder="Наприклад: Дебюти та теорія"
            required
          />

          <label>Короткий опис (необов'язково)</label>
          <input
            v-model="nodeForm.description"
            type="text"
            placeholder="Наприклад: Обговорення варіантів, гамбітів та аналіз партій"
          />

          <div class="perm-config-box">
            <label class="checkbox-label bold-toggle">
              <input type="checkbox" v-model="nodeForm.allowSubforums" />
              Дозволити створювати підрозділи всередині
            </label>

            <div v-if="nodeForm.allowSubforums" class="perm-select-row">
              <label>Мінімальний ранг для створення підрозділів:</label>
              <select v-model.number="nodeForm.minSubforumLevel">
                <option
                  v-for="role in ROLES_HIERARCHY"
                  :key="role.id"
                  :value="role.level"
                >
                  {{ role.level }}. {{ role.label }} і вище
                </option>
              </select>
            </div>
          </div>

          <div class="perm-config-box">
            <label class="checkbox-label bold-toggle">
              <input type="checkbox" v-model="nodeForm.allowTopics" />
              Дозволити створювати теми у цьому розділі
            </label>

            <div v-if="nodeForm.allowTopics" class="perm-select-row">
              <label>Мінімальний ранг для створення тем:</label>
              <select v-model.number="nodeForm.minTopicLevel">
                <option
                  v-for="role in ROLES_HIERARCHY"
                  :key="role.id"
                  :value="role.level"
                >
                  {{ role.level }}. {{ role.label }} і вище
                </option>
              </select>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-cancel" @click="isNodeModalOpen = false">
              Скасувати
            </button>
            <button type="submit" class="btn-save">
              {{ nodeForm.isEdit ? 'Зберегти налаштування' : 'Створити' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import { currentUser } from '../utils/storage.js'
import {
  ROLES_HIERARCHY,
  getUserRolesList,
  getRoleLevel,
  getExtraBadgeInfo
} from '../rolesConfig.js'
import { renderBbCodeHtml } from '../bbcodeParser.js'
import RichTextEditor from './RichTextEditor.vue'
import UserProfileView from './UserProfileView.vue'
import {
  REACTION_TYPES,
  forumNodes,
  forumTopics,
  forumReplies,
  usersByNick,
  isForumLoading,
  initForumListeners,
  createNode,
  updateNode,
  deleteNode,
  createTopic,
  updateTopic,
  incrementTopicViews,
  deleteTopic,
  createReply,
  updateReply,
  deleteReply,
  togglePostReaction
} from '../forumStore.js'

const TOPIC_PREFIXES = [
  'Важливо',
  'На розгляді',
  'Очікування',
  'Передано ГА / ЗГА',
  'Схвалено',
  'Відмовлено',
  'Зачинено'
]

const scrollForumToTop = () => {
  window.scrollTo({ top: 0, behavior: 'instant' })
}

const isCurrentUserBanned = computed(() =>
  Boolean(currentUser.value?.banUntil && currentUser.value.banUntil > Date.now())
)

const isCurrentUserMuted = computed(() =>
  Boolean(currentUser.value?.muteUntil && currentUser.value.muteUntil > Date.now())
)

const formatPunishDate = (ts) => {
  if (!ts || ts >= 4000000000000) return 'ніколи (перманентно)'
  return new Date(ts).toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const getLevelLabel = (lvl) => {
  const found = ROLES_HIERARCHY.find((r) => r.level === Number(lvl))
  return found ? found.label : 'Без розряду'
}

const myLevel = computed(() => getRoleLevel(currentUser.value))

const adminMinLevel = computed(() => {
  const adminRole = ROLES_HIERARCHY.find((r) => r.id === 'admin')
  return adminRole ? adminRole.level : 9
})

const isAdminOrHigher = computed(() => {
  if (!currentUser.value || isCurrentUserMuted.value) return false
  return myLevel.value >= adminMinLevel.value
})

const canConfigureNodes = computed(() => isAdminOrHigher.value)
const canPinTopics = computed(() => isAdminOrHigher.value)

const canEditTopic = (topic) => {
  if (!currentUser.value || !topic) return false
  if (isAdminOrHigher.value) return true
  return topic.author?.toLowerCase() === currentUser.value.nickname?.toLowerCase()
}

const canDeleteTopic = (topic) => {
  if (!currentUser.value || !topic) return false
  if (isAdminOrHigher.value) return true
  return topic.author?.toLowerCase() === currentUser.value.nickname?.toLowerCase()
}

const canEditReply = (reply) => {
  if (!currentUser.value || !reply) return false
  if (isAdminOrHigher.value) return true
  return reply.author?.toLowerCase() === currentUser.value.nickname?.toLowerCase()
}

const canDeleteReply = (reply) => {
  if (!currentUser.value || !reply) return false
  if (isAdminOrHigher.value) return true
  return reply.author?.toLowerCase() === currentUser.value.nickname?.toLowerCase()
}

const activeNodeId = ref(null)
const activeTopicId = ref(null)

const viewedProfileNick = ref(null)
const viewedProfileTab = ref('wall')

const openUserProfile = (nickname, tab = 'wall') => {
  if (!nickname) return
  viewedProfileNick.value = nickname
  viewedProfileTab.value = tab
  scrollForumToTop()
}

const jumpToTopicFromProfile = (topicId) => {
  const foundTopic = forumTopics.value.find((t) => t.id === topicId)
  viewedProfileNick.value = null
  if (foundTopic) {
    openTopic(foundTopic)
  }
}

const activeNode = computed(() =>
  forumNodes.value.find((n) => n.id === activeNodeId.value) || null
)

const activeTopic = computed(() =>
  forumTopics.value.find((t) => t.id === activeTopicId.value) || null
)

const canCreateSubforumHere = computed(() => {
  if (!currentUser.value || isCurrentUserMuted.value) return false
  if (isAdminOrHigher.value) return true
  if (!activeNode.value || activeNode.value.allowSubforums === false) return false
  const minLvl = Math.max(adminMinLevel.value, activeNode.value.minSubforumLevel ?? adminMinLevel.value)
  return myLevel.value >= minLvl
})

const canCreateTopicHere = computed(() => {
  if (!activeNode.value || !currentUser.value || isCurrentUserMuted.value) return false
  if (isAdminOrHigher.value) return true
  if (activeNode.value.allowTopics === false) return false
  const minLvl = activeNode.value.minTopicLevel ?? 1
  return myLevel.value >= minLvl
})

onMounted(() => {
  initForumListeners()
  scrollForumToTop()
  window.addEventListener('ugta-navigate', (e) => {
    const { topicId, profileNick } = e.detail || {}
    if (topicId) {
      const found = forumTopics.value.find((t) => t.id === topicId)
      if (found) openTopic(found)
    } else if (profileNick) {
      openUserProfile(profileNick, 'wall')
    }
  })
})

const getUserAvatar = (nickname, fallbackAvatar = '') => {
  if (!nickname) return fallbackAvatar
  return usersByNick.value[nickname.toLowerCase()]?.avatarUrl || fallbackAvatar || ''
}

const getUserElo = (nickname) => {
  if (!nickname) return 1200
  return usersByNick.value[nickname.toLowerCase()]?.elo ?? 1200
}

const getUserTitle = (nickname) => {
  if (!nickname) return ''
  return usersByNick.value[nickname.toLowerCase()]?.title || ''
}

const getUserSignature = (nickname) => {
  if (!nickname) return ''
  return usersByNick.value[nickname.toLowerCase()]?.signature || ''
}

const getUserRoles = (nickname, fallbackRole = 'unranked') => {
  if (!nickname) return getUserRolesList(fallbackRole)
  const profile = usersByNick.value[nickname.toLowerCase()]
  return getUserRolesList(profile || fallbackRole)
}

const getUserExtraBadges = (nickname) => {
  if (!nickname) return []
  const profile = usersByNick.value[nickname.toLowerCase()]
  const rawList = profile?.extraBadges || []
  return rawList.map((id) => getExtraBadgeInfo(id)).filter(Boolean)
}

const getReactionMeta = (typeId) =>
  REACTION_TYPES.find((r) => r.id === typeId) || REACTION_TYPES[0]

const getMyReaction = (reactionsList = []) => {
  const lower = currentUser.value?.nickname?.toLowerCase()
  if (!lower || !Array.isArray(reactionsList)) return null
  return reactionsList.find((r) => r.nickLower === lower) || null
}

const getUniqueEmojis = (reactionsList = []) => {
  const set = new Set()
  for (const r of reactionsList) {
    set.add(getReactionMeta(r.type).emoji)
  }
  return Array.from(set)
}

const formatReactionsSummary = (reactionsList = []) => {
  if (!reactionsList.length) return ''
  const names = reactionsList.map((r) => r.nick)
  if (names.length <= 3) return names.join(', ')
  return `${names.slice(0, 3).join(', ')} та ще ${names.length - 3}`
}

const handleReact = async (collectionName, itemId, reactionId) => {
  if (!currentUser.value) return
  await togglePostReaction({
    collectionName,
    itemId,
    reactionId,
    actorNickname: currentUser.value.nickname,
    actorAvatar: currentUser.value.avatarUrl || ''
  })
}

const breadcrumbNodes = computed(() => {
  const path = []
  let curr = activeNode.value
  while (curr) {
    path.unshift(curr)
    curr = forumNodes.value.find((n) => n.id === curr.parentId) || null
  }
  return path
})

const childNodes = computed(() => {
  const parentId = activeNodeId.value || null
  return forumNodes.value.filter((n) => (n.parentId || null) === parentId)
})

const getDirectChildren = (nodeId) => forumNodes.value.filter((n) => n.parentId === nodeId)

const currentNodeTopics = computed(() => {
  if (!activeNodeId.value) return []
  return forumTopics.value.filter((t) => t.nodeId === activeNodeId.value)
})

const pinnedNodeTopics = computed(() =>
  currentNodeTopics.value.filter((t) => Boolean(t.isPinned))
)

const regularNodeTopics = computed(() =>
  currentNodeTopics.value.filter((t) => !t.isPinned)
)

const currentTopicReplies = computed(() => {
  if (!activeTopicId.value) return []
  return forumReplies.value.filter((r) => r.topicId === activeTopicId.value)
})

const getAllDescendantNodeIds = (nodeId) => {
  let ids = [nodeId]
  for (const child of getDirectChildren(nodeId)) {
    ids = ids.concat(getAllDescendantNodeIds(child.id))
  }
  return ids
}

const getTotalTopicsCount = (nodeId) => {
  const ids = getAllDescendantNodeIds(nodeId)
  return forumTopics.value.filter((t) => ids.includes(t.nodeId)).length
}

const getTotalPostsCount = (nodeId) => {
  const ids = getAllDescendantNodeIds(nodeId)
  const topics = forumTopics.value.filter((t) => ids.includes(t.nodeId))
  const topicIds = topics.map((t) => t.id)
  const replies = forumReplies.value.filter((r) => topicIds.includes(r.topicId))
  return topics.length + replies.length
}

const getLatestNodeTopic = (nodeId) => {
  const ids = getAllDescendantNodeIds(nodeId)
  const topics = forumTopics.value.filter((t) => ids.includes(t.nodeId))
  return topics.length > 0 ? topics[0] : null
}

const getTopicRepliesCount = (topicId) =>
  forumReplies.value.filter((r) => r.topicId === topicId).length

const goHome = () => {
  viewedProfileNick.value = null
  activeNodeId.value = null
  activeTopicId.value = null
  scrollForumToTop()
}

const openNode = (node) => {
  viewedProfileNick.value = null
  activeTopicId.value = null
  activeNodeId.value = node.id
  isQuickTopicOpen.value = false
  scrollForumToTop()
}

const openTopic = (topic) => {
  viewedProfileNick.value = null
  activeNodeId.value = topic.nodeId
  activeTopicId.value = topic.id
  incrementTopicViews(topic.id)
  scrollForumToTop()
}

const isNodeModalOpen = ref(false)
const nodeForm = reactive({
  isEdit: false,
  id: '',
  title: '',
  description: '',
  allowSubforums: true,
  minSubforumLevel: 9,
  allowTopics: true,
  minTopicLevel: 1
})

const openCreateNodeModal = () => {
  nodeForm.isEdit = false
  nodeForm.id = ''
  nodeForm.title = ''
  nodeForm.description = ''
  nodeForm.allowSubforums = true
  nodeForm.minSubforumLevel = adminMinLevel.value
  nodeForm.allowTopics = true
  nodeForm.minTopicLevel = 1
  isNodeModalOpen.value = true
}

const openEditNodeModal = (node) => {
  nodeForm.isEdit = true
  nodeForm.id = node.id
  nodeForm.title = node.title
  nodeForm.description = node.description || ''
  nodeForm.allowSubforums = node.allowSubforums !== false
  nodeForm.minSubforumLevel = node.minSubforumLevel ?? adminMinLevel.value
  nodeForm.allowTopics = node.allowTopics !== false
  nodeForm.minTopicLevel = node.minTopicLevel ?? 1
  isNodeModalOpen.value = true
}

const handleSaveNode = async () => {
  const titleClean = nodeForm.title.trim()
  if (!titleClean) return

  const payload = {
    title: titleClean,
    description: nodeForm.description || '',
    allowSubforums: nodeForm.allowSubforums,
    minSubforumLevel: nodeForm.minSubforumLevel,
    allowTopics: nodeForm.allowTopics,
    minTopicLevel: nodeForm.minTopicLevel
  }
  const editingId = nodeForm.isEdit ? nodeForm.id : ''
  const parentId = activeNodeId.value || null

  isNodeModalOpen.value = false
  nodeForm.title = ''
  nodeForm.description = ''

  try {
    if (editingId) {
      await updateNode(editingId, payload)
    } else {
      await createNode({
        ...payload,
        parentId
      })
    }
  } catch (err) {
    alert(err?.message || 'Помилка збереження розділу.')
  }
}

const handleDeleteNode = async (id) => {
  if (confirm('Видалити цей розділ?')) {
    await deleteNode(id)
    if (activeNodeId.value === id) goHome()
  }
}

const isQuickTopicOpen = ref(false)
const newTopicPrefix = ref('')
const newTopicTitle = ref('')
const newTopicContent = ref('')
const newTopicLocked = ref(false)
const newTopicPinned = ref(false)

const handleCreateTopic = async () => {
  if (!activeNodeId.value || !canCreateTopicHere.value || !newTopicContent.value.trim()) return
  await createTopic({
    nodeId: activeNodeId.value,
    title: newTopicTitle.value,
    content: newTopicContent.value,
    prefix: newTopicPrefix.value,
    authorNickname: currentUser.value.nickname,
    authorRole: currentUser.value.role,
    authorAvatar: currentUser.value.avatarUrl || '',
    isLocked: newTopicLocked.value,
    isPinned: newTopicPinned.value
  })
  newTopicTitle.value = ''
  newTopicContent.value = ''
  newTopicLocked.value = false
  newTopicPinned.value = false
  isQuickTopicOpen.value = false
}

const isEditModalOpen = ref(false)
const editForm = reactive({
  id: '',
  title: '',
  prefix: '',
  content: '',
  isPinned: false,
  isLocked: false
})

const openEditTopicModal = (topic) => {
  editForm.id = topic.id
  editForm.title = topic.title
  editForm.prefix = topic.prefix || ''
  editForm.content = topic.content
  editForm.isPinned = Boolean(topic.isPinned)
  editForm.isLocked = Boolean(topic.isLocked)
  isEditModalOpen.value = true
}

const handleSaveEditedTopic = async () => {
  if (!editForm.id || !editForm.title.trim() || !editForm.content.trim()) return
  isEditModalOpen.value = false
  await updateTopic(
    editForm.id,
    {
      title: editForm.title.trim(),
      prefix: editForm.prefix,
      content: editForm.content.trim(),
      isPinned: editForm.isPinned,
      isLocked: editForm.isLocked,
      editedText: new Date().toLocaleString('uk-UA', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    },
    currentUser.value?.nickname || 'Адміністрація'
  )
}

const toggleTopicPin = async (topic) => {
  await updateTopic(topic.id, { isPinned: !topic.isPinned })
}

const handleDeleteTopic = async (id) => {
  if (confirm('Видалити цю тему?')) {
    await deleteTopic(id)
    if (activeTopicId.value === id) {
      activeTopicId.value = null
      scrollForumToTop()
    }
  }
}

const isReplyEditModalOpen = ref(false)
const replyEditForm = reactive({
  id: '',
  content: ''
})

const openEditReplyModal = (reply) => {
  replyEditForm.id = reply.id
  replyEditForm.content = reply.content
  isReplyEditModalOpen.value = true
}

const handleSaveEditedReply = async () => {
  if (!replyEditForm.id || !replyEditForm.content.trim()) return
  const rId = replyEditForm.id
  const rContent = replyEditForm.content
  isReplyEditModalOpen.value = false
  await updateReply(rId, rContent)
}

const handleDeleteReply = async (replyId) => {
  if (confirm('Видалити цю відповідь?')) {
    await deleteReply(replyId)
  }
}

const replyText = ref('')
const handleSendReply = async () => {
  if (!activeTopicId.value || !currentUser.value || isCurrentUserMuted.value || !replyText.value.trim()) return
  await createReply({
    topicId: activeTopicId.value,
    content: replyText.value,
    authorNickname: currentUser.value.nickname,
    authorRole: currentUser.value.role,
    authorAvatar: currentUser.value.avatarUrl || ''
  })
  replyText.value = ''
}

const getPrefixClass = (prefix) => {
  if (prefix === 'Важливо' || prefix === 'Відмовлено') return 'prefix-red'
  if (prefix === 'Схвалено') return 'prefix-green'
  if (prefix === 'На розгляді' || prefix === 'Очікування') return 'prefix-orange'
  if (prefix === 'Передано ГА / ЗГА') return 'prefix-purple'
  if (prefix === 'Зачинено') return 'prefix-gray'
  return 'prefix-blue'
}
</script>

<style scoped>
.forum-page {
  color: #ffffff;
}

.breadcrumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: #989795;
  margin-bottom: 14px;
}

.crumb-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.crumb-link:hover {
  color: #81b64c;
}

.crumb-current {
  color: #ffffff;
  font-weight: 700;
}

.forum-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.forum-title {
  margin: 0;
  font-size: 24px;
  font-weight: 900;
}

.forum-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #989795;
}

.admin-controls {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-admin-primary {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 9px 15px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.btn-admin-secondary {
  background: #312e2b;
  color: #e5e7eb;
  border: 1px solid #45423e;
  padding: 9px 14px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.sections-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-card {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  padding: 14px 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.section-main {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  flex: 1;
  min-width: 240px;
}

.section-icon {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  background: rgba(129, 182, 76, 0.16);
  color: #81b64c;
  font-size: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.section-name {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
}

.section-name:hover {
  color: #81b64c;
}

.section-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: #989795;
}

.node-perms-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.perm-pill {
  background: #1a1917;
  border: 1px solid #312e2b;
  padding: 2px 8px;
  border-radius: 5px;
  font-size: 11px;
  color: #989795;
}

.subforums-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.subforum-link-btn {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 4px 10px;
  border-radius: 5px;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.section-stats {
  display: flex;
  align-items: center;
  gap: 18px;
}

.stat-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 56px;
}

.stat-label {
  font-size: 10.5px;
  color: #989795;
  font-weight: 700;
}

.stat-val {
  font-size: 15px;
  font-weight: 800;
}

.last-post-box {
  width: 220px;
  font-size: 12.5px;
}

.last-post-title {
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.last-post-meta,
.no-posts {
  font-size: 11.5px;
  color: #989795;
}

.node-admin-btns {
  display: flex;
  gap: 6px;
}

.btn-row-icon,
.btn-delete-icon {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #d1d5db;
  width: 30px;
  height: 30px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.btn-delete-icon:hover {
  border-color: #ef4444;
  color: #ef4444;
}

.quick-thread-box {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  padding: 14px;
  margin-top: 14px;
  display: flex;
  gap: 12px;
}

.qt-avatar {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: #81b64c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  overflow: hidden;
  flex-shrink: 0;
}

.qt-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.qt-form {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.qt-title-row {
  display: flex;
  gap: 8px;
}

.qt-prefix-select,
.qt-title-input {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 9px 12px;
  color: #ffffff;
  font-size: 13.5px;
}

.qt-title-input {
  flex: 1;
}

.qt-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
}

.qt-checkboxes {
  display: flex;
  gap: 14px;
  font-size: 12.5px;
  color: #bababa;
}

.qt-submit-group {
  display: flex;
  gap: 8px;
}

.btn-qt-cancel {
  background: #312e2b;
  border: none;
  color: #ffffff;
  padding: 8px 14px;
  border-radius: 6px;
  cursor: pointer;
}

.btn-qt-submit {
  background: #81b64c;
  border: none;
  color: #ffffff;
  padding: 8px 16px;
  border-radius: 6px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.threads-table-wrapper {
  margin-top: 14px;
}

.threads-container {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  overflow: hidden;
}

.thread-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid #2e2c29;
  cursor: pointer;
}

.thread-row:hover {
  background: #292724;
}

.pinned-row {
  background: rgba(129, 182, 76, 0.06);
}

.thread-row-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.thread-avatar {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  color: #81b64c;
  overflow: hidden;
}

.thread-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thread-row-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 700;
  font-size: 14.5px;
}

.thread-row-meta {
  font-size: 12px;
  color: #989795;
  margin-top: 2px;
}

.thread-row-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.thread-counters {
  text-align: right;
  font-size: 12px;
  color: #bababa;
}

.views-text {
  color: #989795;
}

.row-quick-actions {
  display: flex;
  gap: 5px;
}

.topic-prefix {
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 800;
}

.prefix-red { background: #dc2626; color: #fff; }
.prefix-green { background: #81b64c; color: #fff; }
.prefix-orange { background: #f59e0b; color: #111827; }
.prefix-purple { background: #9333ea; color: #fff; }
.prefix-gray { background: #4b5563; color: #f3f4f6; }
.prefix-blue { background: #2563eb; color: #fff; }

/* СТОРІНКА ТЕМИ ТА КАРТКИ ДОПИСІВ */
.thread-header-block {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  padding: 16px 18px;
  margin-bottom: 14px;
}

.thread-title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.thread-main-title {
  margin: 0;
  font-size: 21px;
  font-weight: 900;
}

.thread-submeta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
  font-size: 12.5px;
  color: #989795;
}

.topic-manage-bar {
  margin-left: auto;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-topic-tool,
.btn-delete-small {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
}

.btn-delete-small {
  color: #f87171;
}

.post-card {
  display: flex;
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  margin-bottom: 12px;
  overflow: hidden;
}

.post-author-sidebar {
  width: 185px;
  background: #1a1917;
  border-right: 1px solid #2e2c29;
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  flex-shrink: 0;
}

.author-avatar {
  width: 72px;
  height: 72px;
  border-radius: 10px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  font-weight: 900;
  color: #81b64c;
  overflow: hidden;
}

.author-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.author-name {
  font-weight: 800;
  font-size: 14.5px;
}

.author-elo-badge {
  font-size: 11.5px;
  color: #81b64c;
  font-weight: 700;
}

.author-custom-title {
  font-size: 11.5px;
  color: #989795;
}

.ugta-roles-stack,
.ugta-extra-badges-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  margin-top: 2px;
}

.ugta-role-banner,
.ugta-extra-badge {
  display: block;
  width: 100%;
  padding: 3px 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 800;
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
}

.ugta-extra-badge {
  border-color: #f59e0b;
  color: #fbbf24;
}

.post-body {
  flex: 1;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
}

.post-top-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #989795;
  padding-bottom: 8px;
  border-bottom: 1px solid #2e2c29;
  margin-bottom: 10px;
}

.post-right-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.btn-edit-inline,
.btn-delete-tiny {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 12px;
  cursor: pointer;
}

.post-content {
  font-size: 14.5px;
  line-height: 1.65;
  word-break: break-word;
}

.post-reactions-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid #2e2c29;
}

.reactions-summary-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #1a1917;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
}

.like-action-wrapper {
  position: relative;
  margin-left: auto;
}

.reaction-picker-popup {
  display: none;
  position: absolute;
  bottom: 100%;
  right: 0;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 999px;
  padding: 4px 8px;
  gap: 4px;
}

.like-action-wrapper:hover .reaction-picker-popup {
  display: flex;
}

.reaction-emoji-btn {
  background: transparent;
  border: none;
  font-size: 17px;
  cursor: pointer;
}

.btn-like-post {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #d1d5db;
  padding: 5px 11px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.btn-like-post.liked {
  border-color: #81b64c;
  color: #81b64c;
}

.post-signature {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed #312e2b;
  font-size: 12px;
  color: #989795;
  font-style: italic;
}

.reply-box {
  display: flex;
  gap: 12px;
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 9px;
  padding: 14px;
  margin-top: 14px;
}

.reply-avatar {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  background: #81b64c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  overflow: hidden;
  flex-shrink: 0;
}

.reply-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.reply-form {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reply-actions {
  display: flex;
  justify-content: flex-end;
}

.clickable-profile {
  cursor: pointer;
}

.clickable-profile:hover {
  color: #81b64c;
}

.empty-state {
  text-align: center;
  padding: 36px;
  color: #989795;
}

/* МОДАЛКИ */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3500;
  padding: 16px;
}

.modal-card {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 22px;
  width: 100%;
  max-width: 520px;
}

.large-modal {
  max-width: 720px;
}

.admin-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.admin-form input,
.admin-form select {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 9px 12px;
  color: #ffffff;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 10px;
}

.perm-config-box {
  background: #1a1917;
  border: 1px solid #312e2b;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.btn-cancel {
  background: #312e2b;
  border: none;
  color: #ffffff;
  padding: 8px 14px;
  border-radius: 6px;
  cursor: pointer;
}

.btn-save {
  background: #81b64c;
  border: none;
  color: #ffffff;
  padding: 8px 16px;
  border-radius: 6px;
  font-weight: 800;
  cursor: pointer;
}

.banned-screen-wrapper {
  max-width: 680px;
  margin: 20px auto;
}

.ban-alert-top {
  background: rgba(220, 38, 38, 0.2);
  border: 1px solid #dc2626;
  color: #fca5a5;
  padding: 10px 14px;
  border-radius: 8px;
  margin-bottom: 12px;
  font-weight: 700;
}

.ban-main-card {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 32px 24px;
  text-align: center;
}

.ban-big-icon {
  font-size: 48px;
  color: #ef4444;
}

.ban-red-title {
  margin: 10px 0 8px;
  font-size: 20px;
  color: #f87171;
}

.mute-warning-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid #d97706;
  color: #fde68a;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
}

@media (max-width: 760px) {
  .post-card {
    flex-direction: column;
  }
  .post-author-sidebar {
    width: 100%;
    border-right: none;
    border-bottom: 1px solid #2e2c29;
  }
}
/* ========================================================= */
/* МОБІЛЬНА ВЕРСІЯ ФОРУМУ (1 В 1 ЯК В ОРИГІНАЛІ XENFORO)     */
/* ========================================================= */
.forum-page,
.forum-page .container,
.sections-list,
.section-card {
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: hidden;
}

@media (max-width: 768px) {
  .forum-page .container {
    padding: 12px 10px 40px !important;
  }

  .forum-title {
    font-size: 20px !important;
  }

  .sections-list {
    gap: 8px !important;
  }

  /* Компактна картка розділу */
  .section-card {
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 8px !important;
    padding: 11px 12px !important;
    border-radius: 6px !important;
    background: #232220 !important;
    border: 1px solid #32302d !important;
    width: 100% !important;
    min-width: 0 !important;
  }

  /* Іконка зліва + Назва розділу */
  .section-main {
    display: flex !important;
    align-items: center !important;
    gap: 10px !important;
    min-width: 0 !important;
    width: 100% !important;
    flex: none !important;
  }

  .section-icon {
    width: 30px !important;
    height: 30px !important;
    font-size: 16px !important;
    border-radius: 6px !important;
    flex-shrink: 0 !important;
  }

  .section-info {
    min-width: 0 !important;
    flex: 1 !important;
  }

  .section-name {
    font-size: 15px !important;
    font-weight: 800 !important;
    line-height: 1.25 !important;
    color: #f3f4f6 !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
  }

  /* Ховаємо зайві описи, бейджі доступу та кнопки підрозділів на телефонах */
  .section-desc,
  .node-perms-tags,
  .subforums-grid,
  .node-admin-btns {
    display: none !important;
  }

  /* Статистика + остання тема: Теми/Дописи в один рядок, під ними остання тема */
  .section-stats {
    display: flex !important;
    flex-direction: row !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 6px 14px !important;
    width: 100% !important;
    min-width: 0 !important;
    padding-left: 40px !important; /* рівно під назвою розділу */
    box-sizing: border-box !important;
  }

  .stat-box {
    display: inline-flex !important;
    flex-direction: row !important;
    align-items: baseline !important;
    gap: 4px !important;
    min-width: 0 !important;
  }

  .stat-label {
    font-size: 11.5px !important;
    font-weight: 400 !important;
    text-transform: capitalize !important;
    color: #9ca3af !important;
  }

  .stat-label::after {
    content: ':';
  }

  .stat-val {
    font-size: 12px !important;
    font-weight: 700 !important;
    color: #e5e7eb !important;
  }

  /* Блок останньої теми на всю ширину знизу */
  .last-post-box {
    width: 100% !important;
    min-width: 0 !important;
    margin-top: 2px !important;
    padding-top: 7px !important;
    border-top: 1px solid #32302d !important;
    margin-left: -40px !important;
    padding-left: 0 !important;
    width: calc(100% + 40px) !important;
  }

  .last-post-title {
    display: flex !important;
    align-items: center !important;
    gap: 6px !important;
    font-size: 12.5px !important;
    font-weight: 600 !important;
    color: #e5e7eb !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    max-width: 100% !important;
  }

  .last-post-title .topic-prefix {
    flex-shrink: 0 !important;
    font-size: 10px !important;
    padding: 1px 6px !important;
  }

  .last-post-meta,
  .no-posts {
    font-size: 11.5px !important;
    color: #9ca3af !important;
    margin-top: 2px !important;
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
  }

  /* Адаптація списку тем усередині розділу */
  .thread-row {
    flex-direction: column !important;
    align-items: flex-start !important;
    gap: 8px !important;
    padding: 11px 12px !important;
  }

  .thread-row-left,
  .thread-row-right {
    width: 100% !important;
    min-width: 0 !important;
  }

  .thread-row-title {
    flex-wrap: wrap !important;
    font-size: 13.5px !important;
  }

  .thread-counters {
    text-align: left !important;
    display: flex !important;
    gap: 12px !important;
  }

  /* Форма створення теми */
  .qt-title-row {
    flex-direction: column !important;
  }

  .form-row-2 {
    grid-template-columns: 1fr !important;
  }
}
</style>