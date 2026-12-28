/* All games use the same Supabase project and browser session. */
(() => {
  "use strict";
  let initPromise;
  let initializedId;
  const redirectTo = "https://afoolhippo.github.io/home/stamp.html";
  const db = () => {
    if (window.KabaStampDb) return window.KabaStampDb;
    if (typeof kabaDb === "undefined") throw new Error("Supabase client is unavailable");
    return kabaDb;
  };
  async function initialize() {
    const client = db();
    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    let user = sessionResult.data.session?.user;
    if (!user) {
      const result = await client.auth.signInAnonymously();
      if (result.error) throw result.error;
      user = result.data.user;
    }
    if (!user?.id) throw new Error("User ID is unavailable");
    // Insert only when absent; do not overwrite an existing nickname.
    if (initializedId !== user.id) {
      const { error } = await client.from("kaba_users")
        .insert({user_id: user.id});
      if (error && error.code !== "23505") throw error;
      initializedId = user.id;
    }
    return user.id;
  }
  function userId() {
    if (!initPromise) initPromise = initialize().finally(() => {
      initPromise = undefined;
    });
    return initPromise;
  }
  async function award(gameId) {
    if (!/^game[1-9][0-9]*$/.test(gameId)) throw new Error("Invalid game ID");
    const id = await userId();
    const {error} = await db().from("kaba_stamps").insert({user_id:id,game_id:gameId});
    if (error?.code === "23505") return {earned:false};
    if (error) throw error;
    return {earned:true};
  }
  function hasGoogle(user) {
    return !!user?.identities?.some(identity => identity.provider === "google")
      || user?.app_metadata?.providers?.includes("google") === true;
  }
  async function account() {
    const { data, error } = await db().auth.getSession();
    if (error) throw error;
    const user = data.session?.user;
    return { googleLinked: hasGoogle(user), anonymous: user?.is_anonymous === true };
  }
  async function linkGoogle() {
    await userId();
    const state = await account();
    if (state.googleLinked) throw new Error("すでにGoogle連携済みです");
    if (!state.anonymous) throw new Error("匿名アカウントではありません");
    const { error } = await db().auth.linkIdentity({
      provider: "google", options: { redirectTo }
    });
    if (error) throw error;
  }
  async function restoreGoogle() {
    const { error } = await db().auth.signInWithOAuth({
      provider: "google", options: { redirectTo }
    });
    if (error) throw error;
  }
  async function card() {
    const id = await userId();
    const [profile, stamps] = await Promise.all([
      db().from("kaba_users").select("nickname").eq("user_id",id).single(),
      db().from("kaba_stamps").select("game_id,created_at").eq("user_id",id).order("created_at")
    ]);
    if (profile.error) throw profile.error;
    if (stamps.error) throw stamps.error;
    return {nickname:profile.data.nickname,stamps:stamps.data,account:await account()};
  }
  async function setNickname(value) {
    const nickname = String(value).trim() || null;
    if (nickname && Array.from(nickname).length > 24) throw new Error("ニックネームは24文字以内です");
    const id = await userId();
    const {error} = await db().from("kaba_users").update({nickname}).eq("user_id",id);
    if (error) throw error;
  }
  window.KabaStamp = Object.freeze({award,card,setNickname,linkGoogle,restoreGoogle});
})();
