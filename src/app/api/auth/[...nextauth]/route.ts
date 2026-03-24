import NextAuth, { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import GithubProvider from 'next-auth/providers/github';
import dbConnect from '../../../../lib/mongodb';
import User from '../../../../models/User';
import bcrypt from 'bcryptjs';

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          console.error('❌ Auth: Missing email or password');
          throw new Error('Please enter email and password');
        }

        try {
          await dbConnect();
          console.log('✅ Auth: DB connected');

          const user = await User.findOne({
            email: credentials.email.toLowerCase(),
          }).select('+password').lean();

          if (!user) {
            console.error('❌ Auth: No user found for', credentials.email);
            throw new Error('Invalid email or password');
          }
          console.log('✅ Auth: User found:', user.email);

          if (!user.password) {
            // Probably logged in with Google/OAuth before
            console.error('❌ Auth: User exists but has no password (likely OAuth user). Use Google login.');
            throw new Error('Please use Google login for this account.');
          }

          const isValid = await bcrypt.compare(
            credentials.password,
            user.password
          );

          if (!isValid) {
            console.error('❌ Auth: Password mismatch for', user.email);
            throw new Error('Invalid email or password');
          }

          console.log('✅ Auth: Login successful for', user.email);
          return {
            id: user._id.toString(),
            email: user.email,
            name: user.name,
            image: user.image,
          };
        } catch (error: any) {
          console.error('❌ Auth error:', error.message);
          throw new Error(error.message || 'Authentication failed');
        }
      }
    }),
  ],
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 2 * 24 * 60 * 60, // 2 days (172800 seconds)
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === 'google' || account?.provider === 'github') {
        try {
          await dbConnect();
          const u = await User.findOne({ email: user.email });
          if (!u) {
            await User.create({
              email: user.email,
              name: user.name,
              image: user.image,
            });
            console.log(`✅ Auth: New ${account.provider} user created:`, user.email);
          }
        } catch (err) {
          console.error(`❌ Auth: Error during ${account.provider} signIn:`, err);
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        token.picture = user.image;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
        session.user.name = token.name as string;
        session.user.image = token.picture as string;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development',
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };