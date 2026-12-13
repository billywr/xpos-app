package com.blinc.xpos.common.audit;

import com.blinc.xpos.common.web.filter.RequestIdFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Captures request IP, User-Agent, session, correlation ID, and authenticated actor. */
@Component
@Order(Ordered.LOWEST_PRECEDENCE - 10)
public class AuditRequestContextFilter extends OncePerRequestFilter {

  private static final int MAX_IP_LENGTH = 64;
  private static final int MAX_USER_AGENT_LENGTH = 512;

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {
    try {
      String requestId = MDC.get(RequestIdFilter.REQUEST_ID_ATTRIBUTE);
      if (requestId == null || requestId.isBlank()) {
        Object attr = request.getAttribute(RequestIdFilter.REQUEST_ID_ATTRIBUTE);
        requestId = attr != null ? attr.toString() : null;
      }

      String ipAddress = resolveClientIp(request);
      String userAgent =
          sanitizeAndTruncate(request.getHeader("User-Agent"), MAX_USER_AGENT_LENGTH);

      String iamUserId = null;
      String displayName = null;
      String sessionId = null;
      AuditActorType actorType = AuditActorType.SYSTEM;

      Authentication auth = SecurityContextHolder.getContext().getAuthentication();
      if (auth instanceof JwtAuthenticationToken jwtAuth && auth.isAuthenticated()) {
        Jwt jwt = jwtAuth.getToken();
        iamUserId = sanitizeAndTruncate(jwt.getSubject(), 128);
        String preferred = jwt.getClaimAsString("preferred_username");
        if (preferred == null || preferred.isBlank()) {
          preferred = jwt.getClaimAsString("name");
        }
        if (preferred == null || preferred.isBlank()) {
          preferred = iamUserId;
        }
        displayName = sanitizeAndTruncate(preferred, 255);
        String sid = jwt.getClaimAsString("sid");
        if (sid == null || sid.isBlank()) {
          sid = jwt.getId();
        }
        sessionId = sanitizeAndTruncate(sid, 128);
        actorType = AuditActorType.USER;
      } else if (request.getRequestURI() != null
          && request.getRequestURI().startsWith("/api/v1/integrations/")) {
        actorType = AuditActorType.SERVICE;
        displayName = "external-integration";
      }

      AuditContextHolder.set(
          new AuditContext(
              sanitizeAndTruncate(requestId, 128),
              ipAddress,
              userAgent,
              sessionId,
              iamUserId,
              displayName,
              actorType));

      filterChain.doFilter(request, response);
    } finally {
      AuditContextHolder.clear();
    }
  }

  private static String resolveClientIp(HttpServletRequest request) {
    String forwarded = request.getHeader("X-Forwarded-For");
    if (forwarded != null && !forwarded.isBlank()) {
      int comma = forwarded.indexOf(',');
      String first = comma > 0 ? forwarded.substring(0, comma) : forwarded;
      String cleaned = sanitizeAndTruncate(first, MAX_IP_LENGTH);
      if (cleaned != null && !cleaned.isBlank()) {
        return cleaned;
      }
    }
    String realIp = request.getHeader("X-Real-IP");
    if (realIp != null && !realIp.isBlank()) {
      String cleaned = sanitizeAndTruncate(realIp, MAX_IP_LENGTH);
      if (cleaned != null && !cleaned.isBlank()) {
        return cleaned;
      }
    }
    return sanitizeAndTruncate(request.getRemoteAddr(), MAX_IP_LENGTH);
  }

  public static String sanitizeAndTruncate(String value, int maxLen) {
    if (value == null) {
      return null;
    }
    String cleaned = value.replaceAll("[\\r\\n\\t\\p{Cntrl}]", " ").trim();
    if (cleaned.isEmpty()) {
      return null;
    }
    return cleaned.length() > maxLen ? cleaned.substring(0, maxLen) : cleaned;
  }
}
